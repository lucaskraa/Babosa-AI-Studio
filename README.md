# Babosa AI Studio — Cloud v0.2

**Sem instalação e sem modelos de IA no seu PC.** A versão anterior exigia CUDA e podia esgotar VRAM/RAM; a geração local foi desativada. Abra a interface em https://lucaskraa.github.io/Babosa-AI-Studio/ (GitHub Pages). O repositório contém o código estático.

## Como funciona
1. Adicione as cenas e suas imagens de referência, descreva a ação e escreva o diálogo curto em português.
2. Escolha LTX-2 para áudio e vídeo juntos, ou Wan 2.2 para cenas visuais. Clique em gerar. A IA roda em um Space remoto, não no navegador.
3. Qwen3-TTS gera falas separadas com estilo e voz selecionados. Use uma fala por cena para preservar a identidade vocal.
4. Revise cada resultado. Pode gerar novamente, baixar/importar vídeos e áudios, ou gerar as cenas pendentes em fila sequencial. Cenas concluídas são armazenadas em IndexedDB.
5. Quando todas as cenas tiverem vídeo, exporte o episódio. A exportação usa MediaRecorder do navegador (480p padrão, 720p opcional, MP4 quando suportado, senão WebM). Mantenha a aba aberta; ocorre em tempo real, sem carregar IA local. Vídeo mais curto que a voz mantém o último quadro até o áudio terminar. Voz separada substitui o áudio original da cena.

A interface salva o roteiro e os resultados no armazenamento deste navegador. Baixar roteiro em JSON salva o texto/configuração, não os arquivos de mídia.

## Nuvem, cotas e privacidade
Integrações com os Spaces públicos:
- [Lightricks/ltx-2](https://huggingface.co/spaces/Lightricks/ltx-2): vídeo/áudio nativo, até 10s por cena.
- [Wan 2.2 I2V](https://huggingface.co/spaces/zerogpu-aoti/wan2-2-fp8da-aoti-faster): animação de imagem até 5s.
- [Wan 2.2 T2V](https://huggingface.co/spaces/zerogpu-aoti/wan2-2-fp8da-aoti): texto para vídeo até 5s; formato nativo horizontal.
- [Qwen3-TTS](https://huggingface.co/spaces/Qwen/Qwen3-TTS): voz portuguesa e desenho de voz.

Os parâmetros foram conferidos no código público dos Spaces. Eles são serviços externos, sujeitos a filas, cotas, indisponibilidade, alterações e restrição de acesso. A conta/token é opcional e mantida apenas em memória da aba, nunca enviada ao GitHub. A geração envia seu prompt/imagem para o provider selecionado; não use material privado. Não há promessa de geração ilimitada gratuita; confira [cotas oficiais](https://huggingface.co/docs/hub/spaces-zerogpu). LTX-2 pode exigir uma cota maior do que a anônima. Se um Space recusar a API, abra o serviço diretamente e importe o resultado. Não há cobranças iniciadas pelo app.

A sincronização do áudio nativo do LTX é gerada pelo modelo, sem garantia de fala palavra por palavra. Qwen preserva o texto, mas substituir o áudio não faz sincronização labial posterior. Qualidade e coerência entre cenas dependem dos modelos, prompts e imagens.

## Segurança e testes
Os antigos scripts Python e instaladores ficam no histórico e não são necessários. O botão de renderização local foi desativado no script server.py. A Cloud v0.2 usa apenas HTML/CSS/JS e carrega o cliente Gradio sob demanda. Não inicia GPU/IA local nem instala pacotes. A exportação ainda requer reprodução e codificação em tempo real; prefira 480p e feche outros programas se o PC for fraco.

Para hospedar em GitHub Pages, configure Settings > Pages > Deploy from a branch > main / (root).
