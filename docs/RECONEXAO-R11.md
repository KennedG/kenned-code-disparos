# 2.3.2 · R11 — Recuperação de conexão

Base: revisão R10, preservada. Mudança restrita ao coordenador da recuperação; não altera banco, sessão, licenças, campanhas ou os demais módulos.

Foram reproduzidos três defeitos com testes controlados sobre o código anterior: uma preparação manual terminando desconectada podia perder o próximo agendamento automático; o watchdog não recuperava um agendamento perdido no estado desconectado; a indicação de retorno da rede não retomava a recuperação, enquanto tentativas offline podiam gastar o limite.

A R11 verifica periodicamente uma desconexão elegível, rearma a tentativa após a preparação terminar sem prontidão e reage ao retorno da rede. Enquanto o sistema indicar falta de internet, não consome tentativas. Uma transição real offline → online pode abrir uma nova janela limitada, no máximo uma vez por minuto; notificações online repetidas não reiniciam o contador. Permanecem válidos: limite de tentativas, intervalos progressivos, desconexão manual, licença, parada geral, sessão expirada e restrições do WhatsApp.

O código WA_428 continua sendo registrado: não foi ocultado nem transformado em sucesso. A recuperação ainda usa a mesma operação do botão Reconectar. Esta revisão não garante eliminar encerramentos externos do WhatsApp.

## Atualização e recuperação

Encerre o aplicativo também pela bandeja. Guarde o instalador anterior e uma cópia privada completa de `%APPDATA%\Mega Disparos`. Instale a R11 no mesmo usuário Windows sem apagar essa pasta. Não há migração de dados nesta revisão. O mecanismo de backup pré-R10 continua preservado.

Para voltar, encerre o aplicativo e reinstale a versão anterior em Antigos. Guarde antes o perfil atual; restaure a cópia anterior somente se quiser substituir alterações posteriores. Não publique banco, credenciais ou backups.

Confira em Configurações se Reconectar automaticamente está habilitado. Se o limite for atingido, a reconexão permanece bloqueada até ação manual ou uma nova transição de rede elegível; não há repetição infinita. Não ative campanhas de produção para testar a recuperação. Alertas pendentes podem sair após conexão pronta, mas campanhas continuam seguindo os horários e autorizações existentes.

## Alcance da validação

Os testes automatizados e com transporte controlado comprovam os caminhos corrigidos no código, não o motivo de todas as quedas na conta do usuário. Não houve acesso à sessão real, recebimento no celular ou Windows físico. Consulte o relatório externo da entrega para os resultados do pacote e contagens finais. A integração Baileys continua não oficial.
