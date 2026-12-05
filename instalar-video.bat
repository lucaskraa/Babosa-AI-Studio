@echo off
cd /d "%~dp0"
where nvidia-smi >nul 2>&1
if errorlevel 1 (
  echo GPU NVIDIA ou driver nao encontrado. O motor IA de video requer CUDA.
  echo Voce ainda pode usar a montagem de clipes e as vozes locais.
  pause
  exit /b 1
)
nvidia-smi
echo.
echo Este instalador usa PyTorch CUDA 12.8 para drivers NVIDIA recentes.
echo Os downloads podem ocupar varios GB. O modelo sera baixado ao gerar.
choice /C SN /M "Continuar com a instalacao"
if errorlevel 2 exit /b 0
if not exist .venv\Scripts\python.exe py -3.11 -m venv .venv
if errorlevel 1 goto erro
.venv\Scripts\python.exe -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cu128
if errorlevel 1 goto erro
.venv\Scripts\python.exe -m pip install -r requirements-video.txt
if errorlevel 1 goto erro
.venv\Scripts\python.exe -c "import torch; assert torch.cuda.is_available(), 'CUDA indisponivel'; print(torch.cuda.get_device_name(0))"
if errorlevel 1 goto erro
echo Motor de video instalado. Execute iniciar.bat.
pause
exit /b 0
:erro
echo Falha. Verifique Python, driver NVIDIA e os requisitos no README.
pause
exit /b 1
