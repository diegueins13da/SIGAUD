; Instalador de Windows de SIGAUD (T-702, 10 §3.2).
;
; Requisitos para compilarlo (en Windows, con Inno Setup 6.4 o superior):
;   1. Armar el paquete:      npm run release -- --version 1.0.0   (deja build\out\sigaud-1.0.0-win-x64)
;   2. Tener WinSW-x64.exe en build\out\instalador-herramientas (se descarga de github.com/winsw/winsw).
;   3. Tener PostgreSQL 17 para Windows extraído en build\out\instalador-herramientas\pgsql
;      (ZIP oficial de EDB, revisión 17.12-3, SHA-256 6ae2465747d38647b156ad2465b16a3e463e88e4b22bd8e154333144c7b04ef4).
;   4. Compilar:              ISCC.exe instalador\windows\SIGAUD.iss /DVersion=1.0.0
;
; Limitaciones de esta versión (ver 11_TAREAS y ADR-078):
;   - No está firmado con certificado de código (fuera de alcance).
;   - El servicio de SIGAUD corre con la cuenta LocalSystem. La cuenta de servicio con acceso al NAS se configura a mano.
;   - Si se elige la copia incluida, PostgreSQL corre con la cuenta local «sigaud_pg» (ADR-080), no con SYSTEM.

#ifndef Version
  #define Version "1.0.0"
#endif

#define PaqueteSigaud "..\..\build\out\sigaud-" + Version + "-win-x64"
#define HerramientasWinSW "..\..\build\out\instalador-herramientas"
#define PostgresPaquete "..\..\build\out\instalador-herramientas\pgsql"

[Setup]
AppId={{6B0F3E4A-2C1D-4E8B-9A57-51D0C0B7A1F2}
AppName=SIGAUD
AppVersion={#Version}
AppPublisher=SIGAUD
DefaultDirName={autopf}\SIGAUD
DefaultGroupName=SIGAUD
DisableProgramGroupPage=yes
PrivilegesRequired=admin
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=..\..\build\out
OutputBaseFilename=SIGAUD-Setup-{#Version}
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
UninstallDisplayName=SIGAUD {#Version}

[Languages]
Name: "spanish"; MessagesFile: "compiler:Languages\Spanish.isl"

[Files]
; El paquete ya trae Node.js, la API compilada, la interfaz y las dependencias de producción.
Source: "{#PaqueteSigaud}\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion
; WinSW convierte el ejecutable en el servicio «SIGAUD» con la definición de sigaud-servicio.xml.
Source: "{#HerramientasWinSW}\WinSW-x64.exe"; DestDir: "{app}"; DestName: "sigaud-servicio.exe"; Flags: ignoreversion
Source: "sigaud-servicio.xml"; DestDir: "{app}"; Flags: ignoreversion
; PostgreSQL 17 incluido: se usa solo si la cooperativa elige una copia nueva (ver [Code]).
; Se omiten pgAdmin y StackBuilder: SIGAUD no los usa y pesan casi la mitad del paquete de EDB.
Source: "{#PostgresPaquete}\*"; DestDir: "{app}\postgresql"; Excludes: "pgAdmin 4,StackBuilder"; Flags: recursesubdirs createallsubdirs ignoreversion
Source: "preparar-postgresql.ps1"; DestDir: "{app}\instalador"; Flags: ignoreversion

[Dirs]
; Los datos (configuración, respaldos e instalación.token) viven fuera de la carpeta del programa.
Name: "{commonappdata}\SIGAUD\datos"

[Run]
Filename: "{app}\sigaud-servicio.exe"; Parameters: "install"; Flags: runhidden waituntilterminated; StatusMsg: "Registrando el servicio SIGAUD…"
Filename: "{app}\sigaud-servicio.exe"; Parameters: "start"; Flags: runhidden waituntilterminated; StatusMsg: "Iniciando SIGAUD…"

[UninstallRun]
Filename: "{app}\sigaud-servicio.exe"; Parameters: "stop"; Flags: runhidden waituntilterminated; RunOnceId: "DetenerSigaud"
Filename: "{app}\sigaud-servicio.exe"; Parameters: "uninstall"; Flags: runhidden waituntilterminated; RunOnceId: "QuitarSigaud"
; La copia de PostgreSQL se detiene y se quita del servicio. Sus datos se conservan en ProgramData.
Filename: "{sys}\net.exe"; Parameters: "stop SIGAUD-PostgreSQL"; Flags: runhidden waituntilterminated; RunOnceId: "DetenerPostgresSigaud"
Filename: "{app}\postgresql\bin\pg_ctl.exe"; Parameters: "unregister -N SIGAUD-PostgreSQL"; Flags: runhidden waituntilterminated; RunOnceId: "QuitarPostgresSigaud"

[Messages]
FinishedLabel=SIGAUD quedó instalado y en marcha como servicio. Abra http://localhost:3000/instalacion en este equipo para configurar la base de datos y el administrador. El token de instalación está en {commonappdata}\SIGAUD\datos\instalacion.token.

[Code]
var
  PaginaPostgres: TInputOptionWizardPage;
  PaginaCopia: TInputQueryWizardPage;
  PostgresDetectado: Boolean;

{ Busca una instalación de PostgreSQL en el registro de 64 bits (la que deja su instalador oficial). }
function DetectarPostgres(): Boolean;
var
  Nombres: TArrayOfString;
begin
  Result := RegGetSubkeyNames(HKLM64, 'SOFTWARE\PostgreSQL\Installations', Nombres) and (GetArrayLength(Nombres) > 0);
end;

{ Verdadero cuando se instala la copia incluida: si no hay PostgreSQL, o si la persona eligió la copia nueva. }
function InstalarCopia(): Boolean;
begin
  Result := (not PostgresDetectado) or (not PaginaPostgres.Values[0]);
end;

procedure InitializeWizard;
begin
  PostgresDetectado := DetectarPostgres();

  PaginaPostgres := CreateInputOptionPage(wpSelectDir,
    'Base de datos de SIGAUD',
    'Se encontró PostgreSQL en este equipo',
    'Elija qué base de datos usará SIGAUD.', True, False);
  PaginaPostgres.Add('Usar el PostgreSQL que ya está instalado (sus datos se piden en el asistente de SIGAUD)');
  PaginaPostgres.Add('Instalar una copia nueva de PostgreSQL 17 para SIGAUD (recomendado)');
  PaginaPostgres.Values[0] := True;

  PaginaCopia := CreateInputQueryPage(PaginaPostgres.ID,
    'Copia de PostgreSQL para SIGAUD',
    'Puerto y contraseña del superusuario',
    'Guarde la contraseña: la necesitará en el asistente de SIGAUD.');
  PaginaCopia.Add('Puerto (debe estar libre):', False);
  PaginaCopia.Add('Contraseña del usuario postgres:', True);
  PaginaCopia.Add('Repita la contraseña:', True);
  if PostgresDetectado then
    PaginaCopia.Values[0] := '5433'
  else
    PaginaCopia.Values[0] := '5432';
end;

function ShouldSkipPage(PageID: Integer): Boolean;
begin
  Result := False;
  if PageID = PaginaPostgres.ID then Result := not PostgresDetectado;
  if PageID = PaginaCopia.ID then Result := not InstalarCopia();
end;

function NextButtonClick(CurPageID: Integer): Boolean;
var
  Puerto: Integer;
begin
  Result := True;
  if CurPageID = PaginaCopia.ID then
  begin
    Puerto := StrToIntDef(Trim(PaginaCopia.Values[0]), 0);
    if (Puerto < 1024) or (Puerto > 65535) then
    begin
      MsgBox('Escriba un puerto entre 1024 y 65535.', mbError, MB_OK);
      Result := False;
    end
    else if Length(PaginaCopia.Values[1]) < 10 then
    begin
      MsgBox('La contraseña debe tener al menos 10 caracteres.', mbError, MB_OK);
      Result := False;
    end
    else if PaginaCopia.Values[1] <> PaginaCopia.Values[2] then
    begin
      MsgBox('Las contraseñas no coinciden.', mbError, MB_OK);
      Result := False;
    end;
  end;
end;

{ Antes de copiar archivos: si hay una instalación anterior en marcha, sus ejecutables están bloqueados
  y el servicio «SIGAUD» ya existe. Se detiene y se quita su registro; los datos no se tocan. }
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  ResultCode: Integer;
begin
  Result := '';
  Exec(ExpandConstant('{sys}\sc.exe'), 'stop SIGAUD', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  Exec(ExpandConstant('{sys}\sc.exe'), 'delete SIGAUD', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  Exec(ExpandConstant('{sys}\sc.exe'), 'stop SIGAUD-PostgreSQL', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  { Da tiempo a que Windows libere los archivos antes de copiarlos. }
  Sleep(5000);
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  Archivo, Script, Bin, Datos, Parametros: String;
  ResultCode: Integer;
begin
  if (CurStep = ssPostInstall) and InstalarCopia() then
  begin
    { La contraseña viaja en un archivo temporal del instalador, que el script borra al leerlo. }
    Archivo := ExpandConstant('{tmp}\sigaud-superusuario.txt');
    SaveStringToFile(Archivo, PaginaCopia.Values[1], False);
    Script := ExpandConstant('{app}\instalador\preparar-postgresql.ps1');
    Bin := ExpandConstant('{app}\postgresql\bin');
    Datos := ExpandConstant('{commonappdata}\SIGAUD\postgresql\datos');
    Parametros := '-NoProfile -ExecutionPolicy Bypass -File "' + Script + '" -Bin "' + Bin +
      '" -Datos "' + Datos + '" -Puerto ' + Trim(PaginaCopia.Values[0]) +
      ' -ArchivoContrasena "' + Archivo + '"';
    if (not Exec(ExpandConstant('{sys}\WindowsPowerShell\v1.0\powershell.exe'), Parametros, '',
        SW_HIDE, ewWaitUntilTerminated, ResultCode)) or (ResultCode <> 0) then
      MsgBox('No se pudo preparar la copia de PostgreSQL (código ' + IntToStr(ResultCode) +
        '). SIGAUD se instalará, pero la base de datos no estará lista. Revise el mensaje del script en el registro de instalación.',
        mbCriticalError, MB_OK);
  end;
end;
