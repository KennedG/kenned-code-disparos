# Correção de conexão e QR Code

Data de validação: 02/12/2026.

## Falha reproduzida

O aplicativo usava implicitamente a versão de protocolo incluída no Baileys `7.0.0-rc14`: `2.3000.1043857760`. Em uma tentativa anônima real, com sessão nova, o WhatsApp respondeu `405 / Connection Failure`, sem QR.

Mantendo o identificador do navegador da aplicação e alterando apenas o protocolo para a versão indicada na fonte pública do Baileys (`2.3000.1056491763`), o servidor forneceu um QR. O teste foi repetido usando o próprio `WhatsAppAdapter` corrigido: recebeu o evento, gerou a imagem PNG e manteve o estado como aguardando autenticação. Nenhuma conta foi vinculada e nenhuma mensagem de usuário foi enviada.

Essa é uma falha reproduzida na configuração anterior; não é prova de inspeção dos arquivos do computador do cliente. Não houve acesso remoto à pasta `C:\Users\Mega Celulares\AppData\Roaming\Mega Disparos`.

## Correções

- Consulta da versão de protocolo na mesma fonte pública usada pelo Baileys, com prazo máximo, cancelamento, validação estrita e cache de seis horas.
- Versão de protocolo já verificada incluída como alternativa quando a consulta estiver indisponível. Não é necessário alterar a versão visível do aplicativo ou gerar licenças novas.
- Resposta `405` invalida o cache para a próxima tentativa consultar novamente a versão.
- Etapas de preparação, carregamento da sessão, protocolo, abertura de transporte, QR e falha registradas com identificador de rastreamento, sem gravar o conteúdo do QR ou credenciais.
- Sessão protegida ilegível tem erro próprio `WA_SESSION_UNREADABLE`, com instrução de recuperação. Ela não é apagada automaticamente para simular sucesso.
- Botão **Gerar novo QR Code** guarda a sessão anterior como `session-before-new-qr-*.dpapi`, na própria pasta protegida `credentials`, e solicita outra vinculação. Exige permissões de conexão e parada geral, confirmação e licença válida.
- Antes de substituir a sessão, interrompe os envios dos dois módulos. Não reativa campanhas automaticamente após o pareamento; o operador precisa retomar explicitamente.
- Cancelamento durante a preparação impede que uma operação antiga abra um socket depois de desconectar ou iniciar outra vinculação.
- O diálogo de conexão apresenta o código da falha e mantém atualizações do QR sem declarar conexão autenticada antes da hora.

## Como atualizar

1. Feche o Kenned Code Disparos e a Automação antiga, inclusive pela bandeja.
2. Instale a atualização na instalação existente, usando o mesmo usuário do Windows. Não apague a pasta de dados.
3. Abra **Conexão → Conectar**. A consulta de protocolo é automática e uma sessão válida continua sendo reutilizada.
4. Se a sessão não puder ser aberta ou você precisar de outro QR, use **Gerar novo QR Code** e confirme. Campanhas, contatos, mídias, usuários e licença são preservados.
5. No celular, abra **WhatsApp → Dispositivos conectados → Conectar um dispositivo** e leia o QR.
6. Após conectar e conferir os grupos, retome o sistema e escolha as campanhas que devem continuar. A geração de uma nova sessão deixa a parada geral ativa por segurança operacional.

O local padrão permanece `%APPDATA%\Mega Disparos`. Não mova nem exclua `mega.sqlite`, mídias, identidade de licença ou a pasta completa para tentar corrigir o QR. A conexão pertence ao Disparo e continua compartilhada com a Automação.

## Recuperação

A sessão anterior fica criptografada em `%APPDATA%\Mega Disparos\credentials\session-before-new-qr-*.dpapi`. Não envie esses arquivos a terceiros. Só podem ser abertos com os recursos protegidos do usuário original do Windows. Se precisar restaurar essa sessão, encerre completamente o aplicativo, guarde o `session.dpapi` atual em outra cópia protegida e restaure a cópia escolhida com o nome `session.dpapi` na mesma pasta. Isso não reativa um vínculo revogado pelo WhatsApp.

## Validação e limites

Os testes automatizados incluem atualização e cache de versão, formato inválido, falta de rede, tempo limite, QR assíncrono, estado sem falsa autenticação, invalidação por 405, arquivamento de sessão ilegível, preservação de banco/cadastros/licença, cancelamento e permissões. A interface foi exercitada com Chromium e o aplicativo Electron/Linux continuou passando nos fluxos de integração.

**Validação real efetuada:** início de pareamento e geração do QR pelo servidor do WhatsApp, incluindo geração da imagem pelo adaptador do aplicativo. Foi utilizado armazenamento criptografado descartável de teste no Linux, com a rota de rede do ambiente de testes. Nenhuma conta real foi autenticada, nenhuma sessão do cliente foi importada e nenhum convite/disparo foi enviado.

**Ainda pendente:** instalar/atualizar no Windows do cliente, verificar DPAPI e eventuais restrições de rede/antivírus locais, ler o QR pelo celular e confirmar a conexão operacional. Se falhar, registre o código exibido no diálogo ou exporte somente o diagnóstico; não compartilhe a pasta `credentials` nem a identidade da licença.
