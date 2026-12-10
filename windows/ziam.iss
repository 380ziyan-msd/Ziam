; Ziam for Windows installer (Inno Setup 6). Built by .github/workflows/windows.yml
#define AppVer GetEnv("ZIAM_VERSION")

[Setup]
AppId={{DF245436-5200-43C6-9E15-957DA75DBEC3}
AppName=Ziam
AppVersion={#AppVer}
AppVerName=Ziam {#AppVer}
AppPublisher=Ziam Player
AppPublisherURL=https://github.com/380ziyan-msd/Ziam
DefaultDirName={localappdata}\Programs\Ziam
DisableProgramGroupPage=yes
DisableDirPage=yes
PrivilegesRequired=lowest
OutputDir=..\dist
OutputBaseFilename=Ziam-Setup
SetupIconFile=..\icons\ziam.ico
UninstallDisplayIcon={app}\Ziam.exe
UninstallDisplayName=Ziam
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes

[Languages]
Name: "en"; MessagesFile: "compiler:Default.isl"
Name: "fr"; MessagesFile: "compiler:Languages\French.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "..\dist\win\Ziam\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion createallsubdirs

[Icons]
Name: "{autoprograms}\Ziam"; Filename: "{app}\Ziam.exe"
Name: "{autodesktop}\Ziam"; Filename: "{app}\Ziam.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\Ziam.exe"; Description: "{cm:LaunchProgram,Ziam}"; Flags: nowait postinstall skipifsilent
