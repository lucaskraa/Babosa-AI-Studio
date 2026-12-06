# Babosa Studio v5 — experimental, não publicada
Esta versão é separada da versão pública até a validação de um episódio real. Os testes automatizados usam um provedor simulado, não constituem evidência de qualidade ou disponibilidade de GPU.

## Arquitetura
- Frontend estático no GitHub Pages, com interface em português, múltiplas imagens, áudio opcional, duração planejada de 30–300 s e exportação 480p/720p.
- Worker privado na Cloudflare (plano Free), com KV para referências e identificadores de jobs. Apenas modelo `agnes-video-2.5-flash`, clipes de 4–12 s; promoção declarada gratuita pelo fornecedor na data da pesquisa, não garantida permanentemente. Verifique a elegibilidade da conta e não configure pagamentos se o orçamento for zero.
- As chaves da IA são armazenadas como segredo no Worker, nunca no repositório ou no cliente. O código privado de acesso do estúdio fica na memória da aba. Referências de mídia são disponibilizadas ao motor por URLs aleatórias válidas por 24 horas; use apenas material que possa ser enviado ao provedor e acessado por quem conhecer a URL. O KV tem consistência eventual; a fila cliente é sequencial, não é uma garantia de processamento exatamente uma vez sob concorrência.
- Retomada de jobs e clipes pelo IndexedDB. Fila de 1 pedido/min e novas tentativas para 429/503. Timeout ambíguo não dispara outra geração automaticamente.
- Exportação final por MediaRecorder (MP4 se suportado, WebM como alternativa) em tempo real. A IA não roda no PC; a montagem usa CPU/recursos do navegador. Som e diálogo são produzidos pelo motor e podem variar. A qualidade e duração de saídas reais devem ser verificadas.

## Configuração única, somente após confirmar promoção gratuita
1. Criar conta em https://platform.agnes-ai.com/ e confirmar preço zero do modelo Flash e ausência de método de pagamento. Criar chave no painel. Não publicar a chave.
2. Em uma conta Cloudflare Free, criar Worker com `worker.mjs` e um namespace Workers KV vinculado como `STORE`. Adicionar segredos `AGNES_API_KEY` e `STUDIO_ACCESS` (código privado aleatório de pelo menos 32 caracteres), e variáveis `STUDIO_ORIGIN=https://lucaskraa.github.io` e `FREE_PROMOTION_CONFIRMED=yes`. Desativar essa última variável se o preço deixar de ser zero.
3. Depois de validar o Worker, abrir a interface e inserir a URL HTTPS do Worker e o código privado, não a chave Agnes.
4. Verificar uma geração real de 4–12 s, depois dois episódios de pelo menos 80 s no mesmo dia; validar MP4/WebM, duração, conteúdo audiovisual e qualidade audível de fala em português. Só então promover o branch experimental.

## Testes locais
`node test.mjs` valida planejamento, diálogo, autenticação, regras de duração/provedor, armazenamento, recuperação de referência, idempotência sequencial, limitação de fila, consulta de estado, download e rejeição quando promoção não confirmada. O provedor é simulado. Testes reais exigem credenciais e Worker ativo.
