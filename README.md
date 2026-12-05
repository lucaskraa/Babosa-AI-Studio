# Babosa AI Studio — v0.1

Estúdio local de vídeo por IA, sem API paga ou créditos do aplicativo. A interface é HTML/CSS/JS; o servidor local usa a biblioteca padrão do Python. O vídeo é criado pelo modelo LTX-Video 2B (texto/imagem para vídeo via Diffusers), não por uma animação de slides. As vozes são geradas por Piper (leve, CPU) ou Qwen3-TTS VoiceDesign (expressiva, mais pesada). FFmpeg monta o resultado.

## Windows: começar
1. Instale Python 3.11 de 64 bits e FFmpeg (disponível no PATH). Por exemplo, no terminal: `winget install Gyan.FFmpeg` e abra um terminal novo.
2. Baixe/clique em Code > Download ZIP neste repositório e extraia a pasta.
3. Execute `instalar-vozes.bat` para criar o ambiente virtual e baixar a voz brasileira inicial.
4. Execute `iniciar.bat`. O navegador abrirá http://127.0.0.1:8765.
5. Para testar a montagem sem GPU, importe um MP4, escreva uma fala, selecione a voz instalada e gere seu episódio. Sem fala, não precisa instalar a voz.

## Ativar geração de vídeo IA
É preciso uma GPU NVIDIA compatível com CUDA para esta versão. O modo leve reduz a resolução, usa trechos de ~3 s e offload sequencial para RAM; ainda exige vários GB de VRAM e RAM, espaço em disco e tempo. O desempenho depende do hardware e não foi medido aqui. Não instale os modelos antes de verificar a configuração do PC.

Execute `instalar-video.bat` para instalar as dependências automaticamente em computadores com drivers NVIDIA recentes. Alternativamente, no PowerShell, na pasta do projeto, com o ambiente criado:
```powershell
.\.venv\Scripts\python.exe -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cu128
.\.venv\Scripts\python.exe -m pip install -r requirements-video.txt
.\.venv\Scripts\python.exe -c "import torch; print(torch.cuda.is_available()); print(torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'Sem CUDA')"
```
Use a versão CUDA do [instalador oficial do PyTorch](https://pytorch.org/get-started/locally/) adequada ao seu driver; acima é um exemplo para drivers recentes. Na primeira inferência, o modelo é baixado automaticamente do Hugging Face (vários GB). O prompt visual funciona melhor em inglês. Se o computador suportar, pode definir `$env:BABOSA_OFFLOAD='model'` para execução mais rápida e maior consumo de memória, antes de abrir o servidor.

## Vozes
- Baixe mais vozes Piper pelo comando `.\.venv\Scripts\python.exe -m piper.download_voices`, escolhendo modelos pt_BR e usando `--data-dir voices`.
- Opcional: em outro ambiente Python 3.11, instale PyTorch apropriado, `qwen-tts` e `soundfile`. Defina `$env:BABOSA_QWEN_PYTHON='C:\caminho\para\python.exe'` e inicie o servidor nessa sessão. O Qwen recebe instruções de atuação e gera a fala; precisa baixar pesos e pode ser lento na CPU. Voices são desenhadas por fala; timbre constante ainda não é garantido.

## Fluxo
Adicione quantas cenas desejar. Para diálogos, coloque cada fala e seu personagem em sua própria cena e reutilize as imagens. O tempo de fala nunca é cortado: o motor estende a geração quando preciso. Cada trecho IA seguinte parte do último quadro do anterior. A geração funciona em fila local e pode ser cancelada; arquivos permanecem em `renders/`. O projeto pode ser salvo e reaberto em JSON.

## Limitações reais
- Não há serviço ilimitado grátis na nuvem; o processamento é local, com custo de eletricidade e tempo.
- O GitHub Pages pode exibir a interface, mas não executar Python, CUDA ou FFmpeg. Use o servidor local para gerar.
- Saída MP4 720p ampliada a partir da resolução gerada. O modo leve sacrifica detalhe.
- LTX-Video 2B é um modelo de vídeo sem áudio. A voz é sobreposta; a boca não é sincronizada com precisão. A versão seguinte pode integrar um motor de vídeo guiado por áudio. A consistência visual depende das imagens e dos prompts.
- Para clipes importados, a imagem do vídeo pode repetir se a duração solicitada superar o clipe original. Vídeos gerados pela IA são produzidos em trechos novos.
- Verifique as licenças dos pesos e das vozes antes de uso comercial: [LTX](https://huggingface.co/Lightricks/LTX-Video), [Piper](https://github.com/OHF-Voice/piper1-gpl), [Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS). Não estão incluídos no GitHub.
- Servidor somente em 127.0.0.1; não exponha diretamente à internet.

## Testes
`python -m unittest test_engine.py` exige FFmpeg para testar renderização. O teste usa clipes sintéticos somente para validar a montagem, não simula uma IA real.
