@echo off
setlocal
cd /d "%~dp0"
echo Zeta Space 1.0.0 - Windows x64 local installer
echo Downloads source, assets, Microsoft build tools, Node, Python, Git,
echo Dawn and NVIDIA Streamline from upstream. No DLSS 5 NR library.
echo Review INSTALL.md and the upstream terms before continuing.
echo Use a short writable path. Allow 12 GB free. No administrator rights needed.
choice /c YN /n /m "Start local build? [Y/N] "
if errorlevel 2 exit /b 1
if not errorlevel 1 exit /b 1
powershell.exe -NoProfile -NonInteractive -Command "$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; $dir=Join-Path $PWD ('bootstrap-'+[guid]::NewGuid().ToString('N')); New-Item -ItemType Directory -Path $dir | Out-Null; $zip=Join-Path $dir 'python.zip'; [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -UseBasicParsing 'https://www.python.org/ftp/python/3.12.10/python-3.12.10-embed-amd64.zip' -OutFile $zip; if((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne '4ACBED6DD1C744B0376E3B1CF57CE906F9DC9E95E68824584C8099A63025A3C3'){throw 'Python checksum mismatch'}; Expand-Archive -LiteralPath $zip -DestinationPath (Join-Path $dir 'py'); & (Join-Path $dir 'py\python.exe') -B -u ./install.py; exit $LASTEXITCODE"
if errorlevel 1 (
  echo Installation failed. Check the message above. Run again to reuse verified downloads.
  pause
  exit /b 1
)
echo Installation complete. Open Zeta-Space-Game next to this folder.
pause
