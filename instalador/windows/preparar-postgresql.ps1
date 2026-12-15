# Prepara la copia de PostgreSQL que incluye el instalador de SIGAUD (T-702).
# Lo ejecuta el instalador como administrador. Crea un clúster nuevo, una cuenta local dedicada para el servicio
# (PostgreSQL no arranca como administrador ni como SYSTEM en Windows) y registra el servicio «SIGAUD-PostgreSQL».
# No se usa cuando la cooperativa elige un PostgreSQL que ya estaba instalado.
param(
  [Parameter(Mandatory = $true)] [string] $Bin,
  [Parameter(Mandatory = $true)] [string] $Datos,
  [Parameter(Mandatory = $true)] [int] $Puerto,
  [Parameter(Mandatory = $true)] [string] $ArchivoContrasena
)

$ErrorActionPreference = 'Stop'
$cuenta = 'sigaud_pg'
$servicio = 'SIGAUD-PostgreSQL'

function Nueva-ClaveServicio {
  $bytes = New-Object byte[] 24
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  # Se añade un sufijo que cumple los requisitos de complejidad de Windows (mayúscula, minúscula, dígito y símbolo).
  return ([Convert]::ToBase64String($bytes) -replace '[^A-Za-z0-9]', 'x') + 'Aa1!'
}

function Conceder-DerechoServicio([string] $nombre) {
  # Sin «Iniciar sesión como servicio» el servicio no arranca con esa cuenta.
  $sid = (New-Object System.Security.Principal.NTAccount($nombre)).Translate([System.Security.Principal.SecurityIdentifier]).Value
  $cfg = Join-Path $env:TEMP 'sigaud-derechos.inf'
  $db = Join-Path $env:TEMP 'sigaud-derechos.sdb'
  secedit /export /cfg $cfg /areas USER_RIGHTS | Out-Null
  $nuevas = Get-Content $cfg | ForEach-Object {
    if ($_ -match '^SeServiceLogonRight\s*=' -and $_ -notmatch [regex]::Escape($sid)) { "$_,*$sid" } else { $_ }
  }
  Set-Content -Path $cfg -Value $nuevas -Encoding Unicode
  secedit /configure /db $db /cfg $cfg /areas USER_RIGHTS | Out-Null
  Remove-Item $cfg, $db -Force -ErrorAction SilentlyContinue
}

function Comprobar-Codigo([string] $paso, [int] $codigo) {
  if ($codigo -ne 0) { throw "Falló el paso «$paso» (código $codigo)." }
}

# 1. Contraseña del superusuario que escribió la persona; el archivo temporal se borra al leerlo.
$contrasena = (Get-Content -Raw -Path $ArchivoContrasena).Trim()
Remove-Item -Path $ArchivoContrasena -Force

# 2. Cuenta local del servicio, con una clave aleatoria que no se guarda en ningún archivo.
$claveServicio = Nueva-ClaveServicio
$secreto = ConvertTo-SecureString $claveServicio -AsPlainText -Force
if (Get-LocalUser -Name $cuenta -ErrorAction SilentlyContinue) {
  Set-LocalUser -Name $cuenta -Password $secreto
} else {
  New-LocalUser -Name $cuenta -Password $secreto -PasswordNeverExpires -UserMayNotChangePassword `
    -Description 'Cuenta del servicio de PostgreSQL de SIGAUD' | Out-Null
}
Conceder-DerechoServicio $cuenta

# 3. Carpeta del clúster: solo la cuenta de servicio y los administradores pueden escribir en ella.
New-Item -ItemType Directory -Path $Datos -Force | Out-Null
icacls $Datos /grant "${cuenta}:(OI)(CI)F" | Out-Null

# 4. Clúster nuevo, ejecutado como la cuenta de servicio (initdb se niega a correr como administrador).
$pwfile = Join-Path (Split-Path $Datos -Parent) 'superusuario.pwfile'
Set-Content -Path $pwfile -Value $contrasena -NoNewline -Encoding ascii
icacls $pwfile /grant "${cuenta}:R" | Out-Null
$credencial = New-Object System.Management.Automation.PSCredential(".\$cuenta", $secreto)
$initdb = Start-Process -FilePath (Join-Path $Bin 'initdb.exe') -ArgumentList @(
  '-D', $Datos, '-U', 'postgres', '-A', 'scram-sha-256', '--pwfile', $pwfile, '-E', 'UTF8', '--locale=C'
) -Credential $credencial -WorkingDirectory $Bin -LoadUserProfile -Wait -PassThru -WindowStyle Hidden
Remove-Item -Path $pwfile -Force
Comprobar-Codigo 'initdb' $initdb.ExitCode

# 5. Registrar el servicio con la cuenta dedicada y arrancarlo.
$registro = Start-Process -FilePath (Join-Path $Bin 'pg_ctl.exe') -ArgumentList @(
  'register', '-N', $servicio, '-U', ".\$cuenta", '-P', $claveServicio, '-D', $Datos, '-S', 'auto', '-o', "-p $Puerto"
) -Wait -PassThru -WindowStyle Hidden
Comprobar-Codigo 'registrar el servicio' $registro.ExitCode
Start-Service -Name $servicio

# 6. Esperar a que acepte conexiones (hasta 60 segundos).
$listo = $false
for ($intento = 0; $intento -lt 60 -and -not $listo; $intento++) {
  & (Join-Path $Bin 'pg_isready.exe') -h 127.0.0.1 -p $Puerto | Out-Null
  $listo = ($LASTEXITCODE -eq 0)
  if (-not $listo) { Start-Sleep -Seconds 1 }
}
if (-not $listo) { throw "PostgreSQL no respondió en el puerto $Puerto." }

Write-Output "PostgreSQL de SIGAUD listo en 127.0.0.1:$Puerto (servicio $servicio)."
