# Conexão: autenticação e sincronização

Revisão interna `conexao-autenticacao-r16`, mantendo a linha 2.3.2 e os dois painéis integrados. Esta revisão não altera o banco, a licença, a pasta de dados nem a sessão salva.

## O registro enviado

`WA_SOCKET_CREATED`, com nível `info`, informa que o transporte foi criado. Ele não comprova leitura de QR, autenticação, sincronização ou envio de mensagens. A versão de protocolo informada no registro não é, por si só, um erro.

O registro enviado pelo usuário é de 03/12/2026 às 13:09:24, no fuso America/Sao_Paulo. Sem os eventos seguintes, não é possível atribuir uma causa específica à falha do computador do usuário.

## Regressões reproduzidas

- A abertura da sessão exigia uma consulta à lista de bloqueados. Na versão mais antiga, essa consulta não era uma condição para abrir a sessão. A revisão atual usa o keepalive autenticado do próprio protocolo, também utilizado no teste manual e no monitor periódico. A resposta precisa conter a confirmação esperada; abrir um socket ou resolver uma promessa vazia não basta. O caminho legado é mantido apenas quando a biblioteca não oferece a consulta nativa.
- Uma falha isolada da verificação inicial derrubava o transporte. Agora há até duas consultas limitadas no tempo, com uma breve espera, sem enviar mensagens a contatos e sem apagar credenciais.
- A sincronização tinha um corte fixo de 25 segundos. Agora respeita o prazo configurado de recuperação, limitado pelo controle do adaptador. Autenticação e sincronização têm fases separadas no watchdog, evitando consumir o prazo de uma etapa anterior. Uma sincronização que não conclui continua bloqueando os envios; não é apresentada como sucesso.
- Interrupções internas podiam deixar o último registro do rastreamento em `WA_SOCKET_CREATED`. Agora o encerramento por prazo registra `connection.failed` sob o mesmo identificador, distinguindo verificação de autenticação, sincronização e espera do servidor.

Essas regressões foram reproduzidas com sockets controlados. Não demonstram qual delas ocorreu na conta do usuário, cuja sessão não está acessível neste ambiente.

## Percurso registrado

Preparação → transporte criado → negociação → QR, quando necessário → verificação autenticada → sincronização → sessão operacional ou falha.

O evento de criação inclui a revisão interna do aplicativo e se havia uma sessão registrada, sem credenciais. As mensagens comuns continuam curtas; os detalhes ficam no diagnóstico. O estado **Conectado** exige resposta autenticada e conclusão da sincronização. Nenhuma dessas verificações confirma entrega de mensagens a destinatários.

## Atualizar

1. Encerre completamente o aplicativo pela bandeja.
2. Faça uma cópia local protegida de `%APPDATA%\Mega Disparos`, com o mesmo usuário do Windows. Não publique nem envie arquivos de credenciais ou identidade de licença.
3. Instale o novo pacote sobre a instalação existente. Não apague o AppData, campanhas, mídias ou a sessão.
4. Abra Conexão e use Conectar/Reconectar. Uma sessão válida continua sendo reutilizada.
5. Se o WhatsApp exigir outra autenticação, utilize o QR exibido. A atualização não força uma nova vinculação nem retoma campanhas manualmente pausadas.

## Recuperação e diagnóstico

Não há migração de esquema. Para voltar, encerre e execute o instalador anterior sobre a instalação, preservando os dados. Não restaure um backup anterior a novos envios sem conferir os registros operacionais posteriores.

Se a conexão não avançar, use **Diagnóstico → Exportar registros**, preferencialmente com os filtros limpos. O arquivo completo inclui a revisão interna e as etapas seguintes ao transporte, ajudando a distinguir instalação antiga, sessão, rede, resposta do servidor e sincronização. Não compartilhe a pasta `credentials`.

## Limites da validação

A integração Baileys é não oficial. Um teste anônimo real pode confirmar geração de QR, mas não comprova autenticação da conta, DPAPI do cliente, estabilidade prolongada ou entrega de mensagens. Esses pontos ainda exigem validação no Windows com a conta do usuário e destinatários de teste autorizados. Nenhuma atualização pode garantir ausência de quedas externas do WhatsApp ou da internet.
