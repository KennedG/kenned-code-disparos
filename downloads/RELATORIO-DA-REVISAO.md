# Resultado da revisão e validações

## Implementado

- Recuperação de conexão com tentativas progressivas e caminho compartilhado com a reconexão manual; correção do rearmamento depois de falha durante uma tentativa e retorno da rede.
- Verificação de autenticação e sincronização real do protocolo antes de anunciar conexão pronta; suporte ao evento de sincronização separado da abertura do socket.
- Registro persistente de mensagens sem conteúdo, aviso configurável sem descartar pendências e processamento do texto original correlacionado, sem inventar ou executar comandos antigos.
- Fila persistente de captura de oportunidades, análise determinística de mensagens longas, procura genérica para revisão, contadores e filtros adicionais. A pesquisa interativa continua limitada e protegida.
- Exclusão consistente de campanha, pausa do grupo e limpeza das capturas pertencentes a ela, preservando outras campanhas e os comprovantes mínimos contra duplicação.
- Relatório diário operacional configurável, independente do UPTIME, com destinatários autorizados, prévia, teste, histórico, dias/fuso e contadores reais do período.
- Preparação antecipada e limitada de mídia durante o intervalo, validação final e descarte em mudança de sessão/campanha/arquivo, sem reduzir intervalos ou esperar preparação travada.
- Interface sem números de versão na apresentação; ajuda acessível dos botões; formulários, menus e rolagem preservados. Versionamento interno e perfil Windows foram mantidos.
- Diagnóstico com RAM/CPU do processo, filas e conteúdo indisponível. Instalador com apresentação revisada e identidade de atualização preservada.

## Causas demonstradas no código e em testes controlados

1. Uma desconexão durante uma tentativa podia encontrar a trava de recuperação ocupada e não agendar a tentativa seguinte. O finalizador agora reavalia a elegibilidade; não rearma depois de encerrar, trocar de modo, parar ou desconectar manualmente.
2. O retorno da internet podia manter esgotado o orçamento de tentativas. Uma transição real de offline para online pode reabrir um orçamento limitado, com proteção contra repetição de eventos.
3. A abertura do socket não comprova autenticação nem sincronização. A biblioteca instalada emite a conclusão das notificações pendentes separadamente. A revisão aguarda esse evento e o esvaziamento do buffer, com prazo e proteção de geração.
4. O leitor de oportunidades passou a aceitar texto longo, mas ainda chamava o analisador de pesquisa limitado a 2.048 caracteres. O teste com o pedido depois de várias linhas reproduziu a exceção. O caminho interno agora analisa a mensagem completa dentro de limite próprio; casos incompletos ficam para revisão.
5. Pendências de conteúdo estavam ligadas à memória e ao vencimento de uma janela curta. Agora o prazo gera aviso sem apagar a pendência; a identidade original e o vínculo com a conta persistem.
6. A interface solicitava outro snapshot depois de receber uma atualização que já trazia os dados. Esse trabalho duplicado foi removido. O resumo das oportunidades não precisa montar todo o catálogo.

O código WA_428, isoladamente, não identifica a causa externa de cada queda do usuário. Nenhuma sessão real foi disponibilizada nesta execução para demonstrar a origem específica de cada desconexão na loja.

## Testes executados

- **1.490 testes automatizados aprovados, zero falhas**, com SQLite real, serviços de produção e transportes controlados/simulados. Incluem filas, estados incertos, ACK tardio, regras de envio, busca/Excel, permissões, licença, backup, modelos, mídias, lembretes, captura e exclusão/recuperação.
- **9 fluxos da camada desktop aprovados por fachada nativa**: instância única, IPC/bandeja, perfil/identidade, eventos de rede/suspensão, notificações, áudio, licença e recuperação do alarme. Isso não é teste físico do Windows.
- Interface executada com Electron real em Linux/Xvfb, usando integração explicitamente simulada: edição sem perder campos, detalhes abertos, seleção e envio da campanha aos destinos corretos, busca capturada para contato privado, UPTIME, relatório diário, ajuda sem executar ações, configurações e navegação das 16 áreas. A cópia empacotada e a extração do instalador têm evidências próprias anexas.
- Teste de sintaxe de todos os arquivos JavaScript/CommonJS sem falhas.

## Comparação controlada de desempenho

Mesmo ambiente Node, perfis isolados, **40 campanhas / 800 itens / 100 snapshots**, mediana de 3 execuções por revisão, com coleta de lixo antes e depois. Base técnica anterior preservada no ambiente. Os arquivos brutos e o script reproduzível acompanham a entrega.

| Medida do processo backend | Antes | Depois |
|---|---:|---:|
| CPU para 100 snapshots | 2997.6 ms | 2966.6 ms |
| Tempo decorrido | 2901.9 ms | 2898.5 ms |
| RSS após o ensaio | 160.2 MiB | 115.7 MiB |
| Pico de heap observado | 53.5 MiB | 38.6 MiB |
| Heap retido após coleta | 11.5 MiB | 10.6 MiB |

Neste ensaio, RSS final caiu 27.8% e pico de heap 27.7%. CPU e tempo por snapshot ficaram próximos; não há evidência de redução drástica de CPU ou aumento grande da velocidade por snapshot. Consumir diretamente o snapshot recebido também remove uma consulta redundante por atualização, verificado no código. Preparar uma mídia pode acrescentar até o orçamento configurado de memória: o limite padrão é 8 MiB.

Os testes do escalonador confirmam que a preparação ocorre durante o intervalo e que uma preparação travada não atrasa a próxima tarefa. Isso não mede taxa real de entrega no WhatsApp, nem representa RAM/CPU total do aplicativo no Windows. Não foi feito ensaio físico por vários dias.

## O que NÃO foi validado nesta execução

- **Nenhum envio real foi realizado.** Não há evidência de aceitação pelo WhatsApp real, entrega, leitura ou recebimento no celular de teste.
- Não houve acesso à sessão da loja, internet da loja ou máquina Windows do usuário. QR Code, saúde da sessão em produção, recuperação de WA_428 e conteúdo antes não decifrado precisam de teste nessa conta.
- Notificações físicas, áudio/volume/primeiro plano, DPAPI, instalação e atualização numa máquina Windows 10/11 precisam de validação local. O instalador não tem assinatura digital comercial; o Windows pode solicitar confirmação de procedência.
- Não foi feita prova de estabilidade de vários dias. Integração não oficial está sujeita a mudanças, limites e desconexões do WhatsApp.

A entrega é uma **revisão para validação**, não uma afirmação de funcionamento integral em produção. Os passos exatos de atualização, recuperação e teste autorizado estão em ATUALIZAR-E-RECUPERAR.md. A versão anterior permanece recuperável em Antigos.
