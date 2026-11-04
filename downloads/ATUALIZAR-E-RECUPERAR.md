# Atualizar com segurança

1. No aplicativo atual, pare os envios e faça o backup pelo menu Configurações. Guarde esse arquivo em local privado.
2. Encerre o aplicativo também pela bandeja. Para uma recuperação completa local, copie a pasta `%APPDATA%\Mega Disparos` para uma pasta privada de segurança. Essa cópia contém dados e pode conter a sessão protegida: não publique nem compartilhe.
3. Execute `Kenned-Code-Disparos-Setup-x64.exe` no Windows 10/11 de 64 bits, usando o mesmo usuário do Windows e a instalação existente. Não apague a pasta de dados. O instalador preserva o identificador e o perfil antigos.
4. Na primeira abertura desta revisão, um banco existente recebe uma cópia SQLite verificada em `backups\antes-revisao-....sqlite`, antes das alterações aditivas do esquema. Se a cópia falhar por espaço/permissão, a inicialização é interrompida, sem iniciar envios.
5. Confira licença, sessão, grupos reais e configurações. Revise campanhas antes de iniciar qualquer envio. Relatório diário vem desativado até sua configuração explícita.

## Recuperação

Encerre o aplicativo pela bandeja. Preserve uma cópia do perfil novo antes de recuperar. Reinstale o instalador anterior disponível em Antigos e restaure a **cópia completa do perfil feita antes da atualização**, mantendo-a no mesmo usuário do Windows. Não sobreponha bancos enquanto o aplicativo estiver aberto.

Se for necessário recuperar somente o banco automático, primeiro copie o perfil atual inteiro. Com o aplicativo completamente fechado, renomeie o `mega.sqlite` atual e seus eventuais arquivos `mega.sqlite-wal` e `mega.sqlite-shm` para uma pasta de recuperação. Copie o banco `antes-revisao-....sqlite` para `mega.sqlite`. Mantenha intactas as pastas de mídias e credenciais. Não reutilize WAL/SHM de outro banco.

O backup comum do aplicativo não exporta credenciais e não substitui a cópia local completa para voltar exatamente ao estado anterior. A proteção da sessão depende do usuário/Windows original; uma cópia para outro computador pode exigir novo QR Code. A licença continua submetida às regras do serviço existente. Uma recuperação do banco não deve ser usada para repetir envios já aceitos; revise os resultados mais recentes antes de liberar automações.

## Conferência real do WhatsApp

Somente em conta/grupos de teste autorizados:

- Do particular cadastrado, envie `!status`, `!ajuda`, `!mega status`, `!busca` e `!busca iPhone 15 Pro Max 256GB` para o número conectado da loja.
- Confirme no celular que a resposta chegou ao particular correto. Uma aceitação pela integração não é prova dessa conferência.
- Teste também `!busca --excel iPhone 15 Pro Max 256GB` e abra o documento recebido.
- Use “Enviar alerta de teste”, “Enviar relatório de teste” e o teste de UPTIME somente com os destinatários autorizados conferidos.
- Interrompa temporariamente a rede, aguarde a recuperação automática e confira no diagnóstico autenticação, sincronização, geração da sessão e filas. Campanhas aguardam o próximo horário permitido; não devem despejar rodadas perdidas.
- No grupo de origem de teste, publique foto com legenda e um pedido longo. Confira mídia, autor, horário, campanha e deduplicação. Exclua somente a campanha de teste e verifique a pausa do vínculo, sem notificações repetidas.

O código WA_428 indica encerramento do transporte pela integração/servidor; sozinho não comprova uma causa única. O tratamento foi melhorado, mas não é possível prometer ausência de desconexões do serviço externo.
