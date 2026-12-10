// Ziam for Windows — a native window around Ziam Player (WinForms + Microsoft Edge WebView2).
// Loads the live app (always up to date) and falls back to the copy next to Ziam.exe when offline.
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Ziam
{
    static class Program
    {
        [STAThread]
        static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new MainForm());
        }
    }

    public class MainForm : Form
    {
        const string LIVE = "https://380ziyan-msd.github.io/Ziam/?app=win";
        const string APP_HOST = "380ziyan-msd.github.io";
        const string LOCAL_HOST = "ziam.local";
        const string WEBVIEW2_URL = "https://go.microsoft.com/fwlink/p/?LinkId=2124703";

        readonly WebView2 web = new WebView2();
        readonly string dataDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Ziam");
        bool triedOffline;
        bool fullScreen;
        FormWindowState stateBeforeFull;

        [DllImport("dwmapi.dll")]
        static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int value, int size);

        public MainForm()
        {
            Text = "Ziam";
            BackColor = Color.Black;
            MinimumSize = new Size(420, 560);
            StartPosition = FormStartPosition.CenterScreen;
            Size = new Size(1280, 820);
            try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }
            RestoreBounds_();

            web.Dock = DockStyle.Fill;
            web.DefaultBackgroundColor = Color.Black; // no white flash while loading
            Controls.Add(web);

            Load += async (s, e) => await InitAsync();
            FormClosing += (s, e) => SaveBounds();
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            int on = 1; // dark title bar (Windows 10 20H1+ / Windows 11)
            try { DwmSetWindowAttribute(Handle, 20, ref on, 4); } catch { }
        }

        async Task InitAsync()
        {
            try
            {
                Directory.CreateDirectory(dataDir);
                var opts = new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required");
                var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(dataDir, "WebView2"), opts);
                await web.EnsureCoreWebView2Async(env);
            }
            catch (WebView2RuntimeNotFoundException)
            {
                var r = MessageBox.Show(this,
                    "Ziam needs Microsoft Edge WebView2 (free, from Microsoft).\n\nClick OK to download it, install it, then open Ziam again.",
                    "Ziam", MessageBoxButtons.OKCancel, MessageBoxIcon.Information);
                if (r == DialogResult.OK) OpenExternal(WEBVIEW2_URL);
                Close();
                return;
            }

            var core = web.CoreWebView2;
            core.Settings.UserAgent = core.Settings.UserAgent + " ZiamWin/1.0";
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.IsZoomControlEnabled = false;

            string webDir = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "web");
            if (Directory.Exists(webDir))
                core.SetVirtualHostNameToFolderMapping(LOCAL_HOST, webDir, CoreWebView2HostResourceAccessKind.Allow);

            // target=_blank / window.open → default browser
            core.NewWindowRequested += (s, e) => { e.Handled = true; OpenExternal(e.Uri); };

            // Ziam stays inside the window, every other site opens in the browser
            core.NavigationStarting += (s, e) =>
            {
                Uri u;
                if (!Uri.TryCreate(e.Uri, UriKind.Absolute, out u)) return;
                bool web_ = u.Scheme == "http" || u.Scheme == "https";
                if (web_ && u.Host != APP_HOST && u.Host != LOCAL_HOST) { e.Cancel = true; OpenExternal(e.Uri); }
                else if (u.Scheme == "mailto" || u.Scheme == "spotify") { e.Cancel = true; OpenExternal(e.Uri); }
            };

            // offline → bundled copy
            core.NavigationCompleted += (s, e) =>
            {
                if (e.IsSuccess || triedOffline || e.WebErrorStatus == CoreWebView2WebErrorStatus.OperationCanceled) return;
                if (!Directory.Exists(webDir)) return;
                triedOffline = true;
                core.Navigate("https://" + LOCAL_HOST + "/index.html");
            };

            core.DocumentTitleChanged += (s, e) =>
            {
                string t = core.DocumentTitle;
                Text = string.IsNullOrEmpty(t) || t == "Ziam Player" ? "Ziam" : t;
            };

            // full screen: F11, or videos asking for it
            core.ContainsFullScreenElementChanged += (s, e) => SetFullScreen(core.ContainsFullScreenElement);
            core.ProcessFailed += (s, e) =>
            {
                if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited)
                    BeginInvoke(new Action(() => { try { core.Reload(); } catch { } }));
            };

            core.Navigate(LIVE);
        }

        // the WebView2 control forwards keys it doesn't use to the form
        protected override bool ProcessCmdKey(ref Message msg, Keys keyData)
        {
            if (keyData == Keys.F11) { SetFullScreen(!fullScreen); return true; }
            if (keyData == Keys.Escape && fullScreen && web.CoreWebView2 != null && !web.CoreWebView2.ContainsFullScreenElement) { SetFullScreen(false); return true; }
            return base.ProcessCmdKey(ref msg, keyData);
        }

        void SetFullScreen(bool on)
        {
            if (on == fullScreen) return;
            fullScreen = on;
            if (on)
            {
                stateBeforeFull = WindowState;
                FormBorderStyle = FormBorderStyle.None;
                WindowState = FormWindowState.Normal; // needed so Maximized covers the taskbar
                WindowState = FormWindowState.Maximized;
            }
            else
            {
                FormBorderStyle = FormBorderStyle.Sizable;
                WindowState = stateBeforeFull;
            }
        }

        static void OpenExternal(string url)
        {
            try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); } catch { }
        }

        // ---------- remember the window position ----------
        string BoundsFile { get { return Path.Combine(dataDir, "window.txt"); } }

        void RestoreBounds_()
        {
            try
            {
                string[] p = File.ReadAllText(BoundsFile).Split(',');
                var r = new Rectangle(int.Parse(p[0]), int.Parse(p[1]), int.Parse(p[2]), int.Parse(p[3]));
                bool visible = false;
                foreach (var sc in Screen.AllScreens) if (sc.WorkingArea.IntersectsWith(r)) visible = true;
                if (!visible || r.Width < 420 || r.Height < 560) return;
                StartPosition = FormStartPosition.Manual;
                Bounds = r;
                if (p.Length > 4 && p[4] == "max") WindowState = FormWindowState.Maximized;
            }
            catch { }
        }

        void SaveBounds()
        {
            try
            {
                if (fullScreen) return;
                var r = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
                Directory.CreateDirectory(dataDir);
                File.WriteAllText(BoundsFile, r.X + "," + r.Y + "," + r.Width + "," + r.Height + "," + (WindowState == FormWindowState.Maximized ? "max" : "normal"));
            }
            catch { }
        }
    }
}
