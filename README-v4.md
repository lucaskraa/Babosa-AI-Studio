# Babosa AI Studio — Episódios v4

Abra o GitHub Pages: https://lucaskraa.github.io/Babosa-AI-Studio/

1. Cole uma imagem (Ctrl+V), arraste ou use Enviar imagem. A referência é convertida para JPG com lado máximo de 1280 px.
2. Cole um roteiro completo ou um prompt. Para falas e vozes distintas, use linhas `Personagem: fala`; ações e cabeçalhos podem ficar em linhas separadas. O botão Ver plano permite revisar a divisão automática sem gastar GPU.
3. Escolha a duração mínima (80–300 s), formato e modo de áudio. Em Direção, vozes e qualidade, ajuste a interpretação dos personagens e resolução final.
4. Clique Gerar episódio completo. A fila trabalha em clipes de até cinco segundos. Falas longas são divididas sem remover palavras; o episódio pode superar a duração mínima para acomodar o roteiro.
5. Os clipes concluídos são salvos no navegador, individualmente, com IndexedDB. Se uma cota ou erro interromper o trabalho, clique Continuar episódio. Pode substituir clipes e voz individualmente em Clipes e ajustes individuais.
6. Depois de gerar tudo, o app tenta montar o vídeo automaticamente; mantenha a aba aberta. Se necessário, clique Montar vídeo completo. MP4 quando o navegador oferece suporte ao MediaRecorder para MP4, senão WebM. Use 360p para reduzir carga de codificação.

## Motores e limites
- LTX-2.5: geração de vídeo e áudio nativo em Hugging Face Spaces; a fala e o sincronismo não são garantidos palavra por palavra.
- Qwen3-TTS: modo opcional de voz separada, com português e vozes por personagem; substitui o áudio nativo, não refaz sincronismo labial. Pode levar mais tempo/cota.
- Não há IA local nem instalação. A montagem final usa decodificação e codificação leve no navegador em tempo real, mantendo o último quadro se o clipe for menor que a duração planejada ou o áudio. Cada modelo remoto tem suas próprias cotas; o plano gratuito não garante um episódio completo em uma única sessão.
- O texto e a imagem são enviados ao serviço remoto ao gerar, não ao GitHub. O token opcional fica na memória da aba.
- O planejador é baseado em regras, não um modelo de linguagem; roteiros explícitos funcionam melhor. Identidade visual entre clipes depende do modelo e da referência. A versão anterior continua disponível em studio-classic.html com seus dados intactos.

Testes de lógica: `node test-plan.mjs`.
