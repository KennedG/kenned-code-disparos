# Resultado da atualização de estabilidade

Data: 02/12/2026. Base: `15797c6324d6a3f73a9342dbe3652b0bf5fdcfc4`, linha 2.3.2. Revisão interna: `estabilidade-whatsapp-r15`. Pré-lançamento para validação, sem atualização automática de clientes.

## O que foi comprovado no código anterior

- Uma falha de consulta de saúde encerrava uma sessão previamente autenticada, mesmo com transporte aberto.
- O reinício 515 de pareamento emitia desconexão inesperada e preparava a próxima conexão fora da trava comum.
- O código 440 (sessão substituída) era classificado como erro inesperado recuperável.
- Uma conexão breve zerava imediatamente as tentativas, permitindo repetição indefinida durante oscilações.
- O diagnóstico de saúde usava um filtro de comandos/mensagens que podia descartar esse evento.

Quatro verificações de transporte e três de recuperação foram executadas sobre a revisão anterior e falharam, demonstrando a diferença de comportamento. Os mesmos casos passam na revisão atual. Não são provas de que todas essas situações ocorreram no Windows do cliente: o anexo antigo de diagnóstico não estava recuperável e não há acesso à sessão do cliente.

## Correções implementadas

- Keepalive autenticado e limitado no tempo para saúde periódica; sem consultar repetidamente a lista pessoal de bloqueados.
- Coalescimento de verificações simultâneas, intervalo de dois minutos em operação normal e reavaliações espaçadas por pelo menos 15 segundos em caso de falha.
- Uma falha isolada não derruba a sessão nem cria uma nova confirmação de autenticação. Três falhas consecutivas acionam a recuperação controlada. O estado operacional e os registros indicam o problema.
- Reinício esperado de pareamento sob a mesma trava de Conectar/Reconectar, incluindo a gravação protegida das credenciais. Eventos antigos ou repetidos não substituem a sessão atual.
- Sessão substituída por outra instância não inicia uma disputa infinita de reconexão; preserva credenciais e orienta a fechar a outra instância e reconectar.
- Orçamento de tentativas só é renovado após um minuto de prontidão contínua sem falha de saúde.
- Registro direto de `connection.health` com código seguro e quantidade de falhas. Sem QR, chaves, senhas ou conteúdo da sessão.

Arquivos de execução: `src/adapters/whatsapp.cjs`, `src/core/alerts.cjs`. Testes: `test/whatsapp-stability-r15.test.cjs`, `test/alerts-recovery.test.cjs`, `test/recovery-transport-search.test.cjs`. Atualizados metadados e instruções; não há migração de banco.

## Testes executados

| Verificação | Resultado e alcance |
| --- | --- |
| `npm run check` | Aprovado: análise sintática dos arquivos do projeto. |
| `npm test` | 1.623 testes aprovados, zero falhas/cancelamentos/ignorados, em 123 arquivos. |
| Fluxos desktop | Nove fluxos com fachada Electron/nativa: instância, IPC, bandeja, notificações, rede/suspensão, identidade, som, licença e relógio. Não comprova exibição física no Windows. |
| Regressão focada | 45 testes aprovados: saúde, autenticação, QR, recuperação, permissões e proteção da sessão. Incluídos na suíte completa; não somar novamente aos 1.623. |
| Estresse controlado | 100 ciclos de queda 428/recuperação, com solicitações concorrentes e eventos antigos. Um transporte ativo por ciclo e contagens estáveis de listeners. Não equivale a dias de uso com conta real. |
| Interface Chromium | QR assíncrono, troca de painéis, grupos, participantes, modelo persistido, editor preservado, preferências, parada geral e licença. Transporte controlado/simulado. |
| Aplicativo Electron/Linux | Preload, IPC, worker e SQLite reais, navegação integrada e editor preservado. Conexão simulada; não é teste do executável Windows. |
| Handshake WhatsApp real | O próprio adaptador recebeu QR e gerou PNG, usando a versão pública do protocolo 2.3000.1056491763. Conexão anônima; nenhuma conta pareada, nenhuma mensagem de usuário enviada. |
| Pacote Windows | Compilação NSIS x64 concluída; os 87 arquivos de `src` conferem byte a byte no ASAR. Executável da aplicação AMD64, identidade e perfil antigos mantidos, sem bancos/sessões do cliente ou fallback de licença de testes. |

A suíte preserva testes de fila, resultado incerto, confirmação tardia, comandos particulares, captura, buscas, oportunidades, cancelamento, pausa, reconexão, modelos, mídia, backup e permissões. Não foram realizados disparos para clientes ou grupos reais.

O instalador não possui assinatura Authenticode comercial. A compilação cruzada e a conferência do conteúdo não substituem instalar e abrir no Windows.

## Preservação e recuperação

Foi feita uma cópia de segurança local dos fontes antes da alteração. Não havia banco ou credenciais do cliente disponíveis para copiar. Esta revisão mantém o esquema do banco, `%APPDATA%\Mega Disparos`, o identificador `br.com.megadisparos.desktop`, o perfil de licença e a sessão compartilhada de Disparos/Automação.

Antes de atualizar no seu PC, encerre o aplicativo pela bandeja e faça uma cópia local protegida da pasta de dados. Execute o instalador sobre a instalação existente, sem apagar o AppData. Para voltar, encerre e reinstale o pacote anterior. Não restaure um backup antigo depois de novos envios sem conferir os registros operacionais posteriores.

## Validações ainda pendentes

- Instalação e atualização física no Windows 10/11, proteção DPAPI e restrições locais de rede/antivírus.
- Autenticação com a conta do cliente e estabilidade prolongada da sessão.
- Queda e retorno reais da internet durante uma campanha autorizada, conferindo resultados incertos e próxima rodada.
- Envio aceito, recibos de entrega e recebimento verificado no celular de teste autorizado. Nenhum desses resultados é inferido de fila ou de QR.
- Diagnóstico recente do cliente para confirmar a causa específica de suas quedas. O arquivo antigo não pôde ser baixado nesta execução; não houve acesso remoto ao computador.

A integração Baileys é não oficial. Não é possível garantir ausência de desconexões externas. A atualização remove falhas reproduzíveis do aplicativo e mantém a recuperação limitada, preservando os estados reais dos envios.
