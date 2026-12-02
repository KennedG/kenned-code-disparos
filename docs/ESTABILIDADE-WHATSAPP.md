# Atualização de estabilidade da conexão

Base: linha 2.3.2 do Kenned Code Disparos, revisão interna `estabilidade-whatsapp-r15`. A integração Baileys continua sendo não oficial. Não foram adicionados módulos de vendas ou financeiro.

## Defeitos identificados e correções

1. **Uma consulta de saúde malsucedida encerrava imediatamente a sessão.** O monitor consultava a lista de bloqueados a cada dois minutos e, em qualquer erro ou demora, abortava o transporte. Agora utiliza a consulta autenticada de keepalive suportada pelo protocolo, com prazo limitado, uma operação por vez e três verificações consecutivas antes de substituir uma sessão sem resposta. Uma falha isolada mantém a sessão; o diagnóstico e o estado operacional mostram a verificação pendente. A data da última confirmação real não é atualizada em caso de falha. Isso não é confirmação de entrega de mensagens.
2. **O reinício solicitado após o pareamento não compartilhava a trava de preparação.** A resposta 515 disparava uma chamada interna fora da trava usada por Conectar/Reconectar e era apresentada como desconexão inesperada. O reinício, incluindo a gravação da sessão, agora permanece sob a mesma operação exclusiva. Eventos repetidos ou antigos não podem substituir a conexão atual. Não é gerado um incidente de desconexão para esse reinício esperado.
3. **Sessão substituída era tratada como erro temporário.** A resposta 440 agora suspende novas tentativas automáticas, preserva as credenciais e orienta a fechar outras instâncias que usam a mesma sessão antes de reconectar manualmente. Isso evita uma disputa automática entre instâncias; não exige apagar a sessão.
4. **Uma conexão muito breve zerava o limite de tentativas.** O orçamento agora só é renovado após um minuto contínuo de prontidão sem falha de saúde. Oscilações não provocam um ciclo infinito de tentativas com intervalo sempre reiniciado.
5. **A falha de saúde podia ficar ausente dos registros.** Ela passava por um filtro reservado a mensagens e comandos. Agora é registrada diretamente em `connection.health`, com identificador, quantidade de falhas e código seguro, sem conteúdo de sessão, QR, senha ou licença.

São defeitos reproduzidos no código anterior com eventos controlados. Eles não demonstram qual deles ocorreu no computador do cliente. O diagnóstico antigo anexado na conversa não pôde ser recuperado e a sessão ativa do cliente não está disponível neste ambiente.

## Atualização preservando dados

1. Encerre completamente o aplicativo pela bandeja. Feche também outras cópias que usem a mesma sessão.
2. Faça uma cópia local protegida da pasta `%APPDATA%\Mega Disparos`, usando o mesmo usuário do Windows. Não publique nem envie a pasta `credentials` ou a identidade de licença.
3. Execute o instalador atualizado sobre a instalação existente. Não desinstale apagando dados e não exclua a pasta do aplicativo.
4. Abra o aplicativo. A sessão válida deve ser reutilizada; esta atualização não apaga nem substitui credenciais para tratar uma desconexão comum.
5. Verifique o estado da conexão e os registros. Se houver sessão substituída, feche a outra instância e use Reconectar. Leia novo QR somente se o WhatsApp exigir autenticação.

Não há migração de banco nesta revisão. O identificador da aplicação, diretório de dados, banco, controles de duplicidade, licença e conexão compartilhada com Automação foram preservados. Os envios incertos permanecem para revisão, sem repetição cega. A recuperação continua respeitando a parada geral, a desconexão manual e a programação das campanhas.

## Recuperação da versão anterior

Encerre o aplicativo e execute o instalador anterior, preservando os dados locais. Como não houve mudança de esquema, a revisão anterior continua compatível. Se precisar restaurar a cópia de segurança, guarde primeiro o estado atual e restaure com o mesmo usuário do Windows. Não restaure uma cópia antiga após novos envios sem conferir os controles operacionais, pois ela pode perder registros de confirmação posteriores ao backup.

## Verificação no computador do cliente

Após atualizar, conectar e conferir prontidão autenticada/sincronizada, mantenha o aplicativo em uso e exporte os registros caso haja nova queda. Informe o horário e se o botão Reconectar recupera a sessão. Use a área Diagnóstico/Logs, sem compartilhar credenciais. Os códigos 428, 440, 401 e os resultados de `connection.health` são situações diferentes.

Ainda exigem validação no Windows com a conta do cliente: instalação e DPAPI, leitura do QR quando necessária, sessão autenticada por período prolongado, perda/retorno da internet e confirmação de envio/recebimento em destinatário de teste autorizado. O teste anônimo real de QR não comprova esses fluxos.

Nenhum aplicativo pode garantir ausência de quedas causadas por internet, suspensão, revogação de sessão ou mudanças do WhatsApp. Esta atualização remove desligamentos provocados por uma falha isolada do monitor e limita a recuperação sem inventar conexão ou entrega.
