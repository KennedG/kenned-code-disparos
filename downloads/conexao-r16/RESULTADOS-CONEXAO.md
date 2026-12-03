# Resultado da correção de abertura da sessão

Data: 03/12/2026. Base: revisão `66299958e4820d5252bb29934cc35b053d6268db`, linha 2.3.2, sem vendas ou financeiro. Revisão interna: `conexao-autenticacao-r16`. Pré-lançamento para validação; não promove atualização automática dos clientes.

## Registro analisado e limites

O evento fornecido pelo usuário, `WA_SOCKET_CREATED`, é informativo: confirma a criação do transporte. Não comprova QR, autenticação ou sessão operacional. O protocolo 2.3000.1056491763 também foi utilizado em um novo handshake anônimo real e o servidor forneceu QR. Esse resultado não permite atribuir a falha da sessão do cliente ao protocolo ou declarar que a conta dele conectou.

Foram lidos o código atual, o código anterior da linha R8 e os registros disponíveis dos testes. Não houve acesso remoto à pasta Windows do usuário nem aos eventos posteriores ao registro individual enviado. Não há causa específica da queda da conta do cliente comprovada por esse registro sozinho.

## Problemas reproduzidos e correções

1. A conexão passou a exigir a consulta à lista de bloqueados, que não era uma condição de abertura no código R8. Reproduzimos uma falha dessa consulta impedindo uma sessão com protocolo operacional de avançar. A revisão usa o ping autenticado do protocolo; teste manual, verificação inicial e saúde periódica compartilham o mesmo método. Uma resposta vazia ou fora do formato não é aceita como autenticação. O caminho legado é mantido quando a biblioteca não oferece query nativa.
2. Uma falha transitória na verificação inicial abortava imediatamente o transporte. Agora há até duas consultas limitadas no tempo, separadas por uma breve espera. Isso não envia mensagens a contatos, não exclui credenciais e não autoriza envios antes da confirmação.
3. Havia um corte fixo de 25 segundos para a sincronização. O teste com relógio controlado reproduziu a interrupção aos 26 segundos, ainda dentro do prazo configurado. A espera agora usa o prazo configurado, limitado pelo adaptador. O watchdog acompanha separadamente negociação, autenticação e sincronização; não conta tempo de uma fase anterior como travamento da seguinte. Se faltar confirmação de sincronização, permanece bloqueado e registra erro próprio.
4. Abortos internos podiam deixar o rastreamento sem uma etapa de falha após `WA_SOCKET_CREATED`. Agora registram `connection.failed` com o mesmo identificador. A criação do transporte inclui a revisão interna e apenas um indicador de sessão registrada, sem credenciais.
5. Prazos de consultas da sessão usavam um código de erro de verificação de grupo. Agora são identificados como `WA_SERVER_PROBE_TIMEOUT`, `WA_AUTH_PROBE_FAILED` ou `WA_INITIAL_SYNC_TIMEOUT`, conforme a etapa.

Duas regressões foram executadas sobre os fontes R15 e falharam: dependência de blocklist e corte fixo da sincronização. Os mesmos casos passam na revisão atual. Isso demonstra os defeitos no código, sem afirmar que representam todos os motivos de falha do Windows do cliente.

## Testes efetivamente executados

| Teste | Resultado e alcance |
| --- | --- |
| Análise sintática | `npm run check` aprovado. |
| Suíte completa final | 1.635 testes em 124 arquivos; todos aprovados, sem falhas, cancelamentos ou testes ignorados. |
| Regressão direcionada | 78 testes aprovados de autenticação, sincronização, QR, recuperação e transporte privado. Estão incluídos na suíte completa; não somar novamente ao total. |
| Autenticação | Query nativa sem API de blocklist, erro de blocklist sem bloquear o protocolo, uma falha temporária e sucesso posterior, falha persistente nas tentativas limitadas, tempo limite e resposta sem confirmação. |
| Sincronização | Ausência de confirmação mantém bloqueio; conclusão após 25 segundos funciona dentro do prazo configurado; watchdog respeita as fases e continua limitado. Relógio/eventos controlados. |
| Sessão e privacidade | Credenciais preservadas, desconexão manual cancela retomada tardia, rastreamento completo, mensagens de erro sem tokens ou QR. |
| Recuperação | Mantidos os testes R14/R15, incluindo 100 ciclos controlados de queda/recuperação sem multiplicar conexões ou listeners. Não é teste de duração prolongada com uma conta real. |
| Interface Chromium | QR assíncrono, navegação entre painéis, grupos/participantes, modelo persistido, editor preservado, preferências, parada geral e licença. Conexão controlada/simulada. |
| Electron/Linux | Preload, IPC, worker e SQLite reais; painéis integrados e conexão simulada compartilhada. Não é execução física do instalador Windows. |
| Desktop | Nove fluxos com fachada nativa. Exibição física de notificações e som no Windows não foram verificados. |
| WhatsApp real | O adaptador recebeu QR e gerou PNG em conexão anônima. Nenhuma conta foi pareada e nenhuma mensagem de usuário foi enviada. |
| Pacote Windows | NSIS x64 compilado, identidade antiga preservada e 87 arquivos de execução conferidos byte a byte no ASAR. Sem banco/sessão do cliente, chaves administrativas ou fallback de licença de teste. Não equivale a instalar no Windows. |

Os registros dos testes estão no arquivo de evidências. O instalador não possui assinatura Authenticode comercial.

## Arquivos alterados

Execução: `src/adapters/whatsapp.cjs`, `src/core/alerts.cjs`. Testes: `test/connection-authentication-r16.test.cjs`, `test/alerts-recovery.test.cjs`, `test/recovery-transport-search.test.cjs`. Metadados e instruções de atualização foram atualizados. Nenhum esquema de banco foi alterado.

## Atualizar e recuperar

Encerre pela bandeja, faça uma cópia local protegida de `%APPDATA%\Mega Disparos` e execute `Kenned-Code-Disparos-Conexao-Setup-x64.exe` sobre a instalação. Não apague o AppData nem remova a sessão para tentar corrigir a conexão. A sessão válida deve continuar sendo reutilizada. O aplicativo mantém os cadastros, licença, dois painéis e uma única conexão compartilhada.

Para voltar, encerre e execute o instalador anterior preservando os dados. Não restaure um backup anterior a novos envios sem conferir os controles operacionais posteriores. Foi feito backup dos fontes antes das alterações; os dados e credenciais do cliente não estavam disponíveis neste ambiente para copiar.

## Validações pendentes

Instalação e atualização física no Windows 10/11, DPAPI do usuário, autenticação efetiva da conta, estabilidade prolongada, queda/retorno reais de internet e envio/recebimento por destinatário de teste autorizado. O teste anônimo de QR não comprova esses resultados.

Se a sessão ainda não avançar, o diagnóstico completo exportado pelo aplicativo é necessário para conferir o ponto de parada e a revisão instalada. A integração Baileys é não oficial; não é possível garantir ausência de quedas externas nem declarar o problema específico do cliente resolvido apenas com testes controlados.
