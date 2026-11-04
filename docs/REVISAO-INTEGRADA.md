# Revisão integrada do Kenned Code Disparos

A linha existente foi preservada, sem módulos de vendas, financeiro, estoque ou IA. A integração continua sendo Baileys, **não oficial**. Nenhum programa pode impedir o WhatsApp de encerrar uma conexão, expirar uma sessão ou limitar uma conta. Esta revisão trata a recuperação e os estados do aplicativo; não contorna limites do serviço.

## Conexão e mensagens indisponíveis

A reconexão manual e a automática usam o mesmo caminho de preparação e conexão. Foram corrigidos casos reproduzidos em testes controlados em que uma desconexão durante uma tentativa não rearmava a próxima tentativa, e em que o retorno da internet não reabria uma sequência limitada de recuperação. Desconexão manual, parada geral, licença bloqueada e credenciais inválidas continuam sendo respeitadas.

“Conectado” exige identidade da conta, transporte válido, consulta autenticada ao servidor e conclusão das notificações pendentes/sincronização da integração. A confirmação de sincronização pode chegar em um evento separado da abertura do socket. Um temporizador limitado acompanha essa confirmação; a geração da sessão impede eventos antigos de declarar uma sessão nova como pronta. Não é realizada mensagem de teste a um contato para verificar a conexão. Essa verificação não garante capacidade futura de enviar para todos os grupos, nem entrega ao celular.

Mensagens sem conteúdo decifrado têm um registro persistente de metadados, vinculado à conta, chat, autor e ID originais. O prazo configurável em Configurações produz aviso único; não apaga a pendência. Se o conteúdo original for disponibilizado em evento correlacionável, ele é processado uma vez, com horário original. Comandos antigos não são executados como novos. A biblioteca nem sempre consegue recuperar conteúdo ausente; o aplicativo não inventa o texto nem promete obter todo o histórico.

## Campanhas e desempenho

A próxima mídia pode ser lida e validada durante o intervalo entre envios. Há no máximo uma preparação por adaptador, orçamento padrão de 8 MiB e limite configurável de 16 MiB. Preparação lenta não bloqueia o envio devido: o caminho normal continua disponível. Alteração do arquivo, campanha, sessão, pausa, horário ou permissão invalida a preparação. A submissão real continua verificando todos os bloqueios e respeitando o intervalo.

Atualizações já recebidas do backend são utilizadas diretamente pela interface, sem uma segunda consulta de snapshot. Resumos não recalculam o catálogo completo de oportunidades. Preferências nativas não são republicadas quando não mudam. O relatório de desempenho acompanha medições controladas do processo backend; não representa uma medição do aplicativo completo no Windows nem comprova redução de RAM em uso durante vários dias.

## Oportunidades e exclusão

O reconhecimento é determinístico e examina o texto completo dentro do limite documentado de 262.144 caracteres. O limite de 2.048 caracteres da pesquisa interativa não interrompe mais a análise de uma publicação longa. Procura genérica, contexto misto ou característica duvidosa exige revisão; não autoriza sugerir outro aparelho.

A captura usa uma fila SQLite persistente, com deduplicação, contadores e retomada. Existem filtros por campanha, grupo, estado, intenção, produto e período. A interface mostra monitoradas, analisadas, identificadas e pendências, referentes aos registros retidos. Eventos simultâneos, republicações, limites por contato, silenciamento e resultados incertos continuam protegidos pelos controles existentes.

Excluir uma campanha vinculada pausa o vínculo do grupo, cancela pendências e apaga as capturas, oportunidades e conteúdos temporários pertencentes exclusivamente à campanha. Dados compartilhados com outra campanha são preservados. Permanecem apenas os comprovantes operacionais necessários para impedir repetição e registrar resultados tardios. Isso não apaga nenhuma mensagem do WhatsApp. Criar ou vincular outra campanha exige ação explícita e começa, por padrão, na retomada; não recupera automaticamente publicações antigas.

## Relatório diário e UPTIME

Em Mais ferramentas → Automação → Relatório diário, configure horário, fuso, dias, formato, seções e destinatários administradores autorizados. Grupos devem ser escolhidos e autorizados explicitamente. O recurso inicia desativado e é independente do UPTIME.

O horário 00:00 resume o dia anterior. Outros horários resumem o dia da execução até a geração. Não há avalanche de relatórios atrasados depois de suspensão/reinício. O envio automático usa uma identidade por data e destinatário; gerar uma versão manual atualizada é uma ação separada identificada no texto. A parada geral e a licença bloqueiam novas tarefas.

Os números são calculados dos registros retidos do período. Aceitação, entrega, falha, incerteza e pendência são estados diferentes. Tempo observado não inclui computador desligado ou suspensão. Antes da instalação desta revisão não há medição retroativa fictícia de indisponibilidade ou reinicializações. Campanhas antigas sem data de conclusão registrada não recebem uma data inventada.

## Interface, ajuda e instalador

Identificadores de versão foram ocultados das telas, mensagens comuns, janela Sobre e apresentação do instalador. O versionamento técnico, o identificador do aplicativo e o perfil de dados permanecem para compatibilidade. Campanhas e textos dos usuários não são reescritos para remover números que façam parte de seu conteúdo.

Os controles têm ajuda ao passar o mouse ou receber foco. O botão “?” e F1 ativam ajuda sem executar a ação; Escape encerra a ajuda. A parada de emergência permanece utilizável. Formulários, menus abertos e rolagem do editor são preservados em atualizações de segundo plano. A aparência é adaptável a janelas menores; isso não transforma o instalador Windows em aplicativo Android/iOS.

## Validação necessária no ambiente do usuário

Os testes automatizados usam SQLite real e transportes controlados. O teste de interface usa Electron real com uma sessão de simulação explicitamente identificada. Nenhum desses testes comprova recebimento em WhatsApp real.

Ainda é necessário instalar/atualizar em Windows 10 ou 11, verificar DPAPI, notificações e áudio físicos, conectar a conta da loja e acompanhar os testes autorizados no particular cadastrado. Também é necessário um ensaio prolongado na máquina da loja para medir o total de RAM/CPU e a estabilidade durante dias. Não houve envio a clientes, grupos de produção ou números escolhidos por suposição.
