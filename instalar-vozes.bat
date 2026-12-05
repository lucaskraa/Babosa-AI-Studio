@echo off
cd /d "%~dp0"
if not exist .venv\Scripts\python.exe py -3.11 -m venv .venv
if errorlevel 1 goto erro
.venv\Scripts\python.exe -m pip install -r requirements-voice.txt
if errorlevel 1 goto erro
if not exist voices mkdir voices
.venv\Scripts\python.exe -m piper.download_voices --data-dir voices pt_BR-faber-medium
if errorlevel 1 goto erro
echo Voz instalada. Execute iniciar.bat.
pause
exit /b 0
:erro
echo Falha na instalacao. Confira Python 3.11 e conexao.
pause
exit /b 1
