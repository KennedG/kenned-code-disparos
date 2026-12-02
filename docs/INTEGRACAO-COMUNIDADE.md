# Disparos + Automação Comunidade

## Base e análise antes das alterações

O projeto principal é `KennedG/kenned-code-disparos`, commit de base `0d79dd92278a49cddbce0175ebcaf1bee06ed6ee`, linha interna 2.3.2. A outra entrada é o arquivo fornecido `Automacao-Comunidade-Codigo-Fonte-1.0.1.zip`. O pacote contém código, sem banco de clientes ou sessão de WhatsApp. A cópia das fontes anteriores às alterações está em `fontes-antes-integracao.tar.gz` na entrega.

Ambos usam Electron 44.5.1, SQLite do Node e Baileys 7.0.0-rc14. Não foi necessário instalar outra biblioteca de WhatsApp ou executar outro aplicativo. A integração Baileys continua sendo **não oficial**. Disponibilidade de participantes, telefones, recibos e histórico depende da conta, permissões e dados realmente disponibilizados pelo WhatsApp.

O Disparo já possui autenticação, permissões, licença, sessão protegida, reconexão, campanhas, buscas, oportunidades, lembretes, biblioteca, relatórios operacionais e fila central. A Automação possui identificação de participantes, autorização documentada de contatos, modelos, campanhas de convites, intervalos, agendamento, histórico, reservas de destinatários e registro permanente contra convites repetidos. Seu executável, inicializador, sessão, simulador e reconector independentes não são incorporados.

Os conflitos encontrados eram clientes e ciclos de conexão próprios, filas sem arbitragem comum, identidade de aplicativo/pasta diferente, esquemas SQLite diferentes, configurações gerais duplicadas, ausência de usuário proprietário nos registros antigos da Automação e interface com identificadores globais que colidiriam se copiados diretamente.

## Implementação

- O Disparo continua sendo o único executável e inicializador, com seu identificador de instalação e pasta de dados anteriores. Seu licenciamento, usuários, credenciais e sessão não foram migrados para outra identidade.
- O menu abre **Painel de Disparos** e **Automação**. O segundo mantém painel, grupos/participantes, campanhas de convites, contatos, modelos, histórico e preferências próprias.
- O painel de Automação usa um documento local isolado no mesmo aplicativo. Ele não inicia outro Electron, processo de WhatsApp, QR ou reconector. Atualizações em segundo plano preservam seu documento e formulários abertos. O acesso a operações passa pela ponte do Disparo, com validação da janela de origem e autorização no backend.
- `SharedCommunityAdapter` é uma fachada da conexão existente. Recebimento, status, recibos, consulta de grupos e participantes e envio usam o adaptador principal. A configuração da conexão abre a área comum.
- Envios de convites passam por `Scheduler.runExternalSubmission`, o mesmo árbitro de transporte usado pelo restante do sistema. A origem é `community`; campanhas e tarefas de convites continuam identificadas no banco do módulo. Uma tarefa cancelada enquanto aguarda sua vez não pode ser submetida depois.
- O intervalo dos convites respeita a preferência da campanha, o mínimo interno e as restrições conhecidas da integração. A espera pela fila também pode terminar sem submissão; o resultado fica explícito no histórico, sem afirmar que houve envio.
- Pausar/encerrar uma campanha de convites afeta apenas aquela execução. “Parar convites” afeta a Automação. **PARAR TODOS OS ENVIOS**, comandos administrativos de parada geral e bloqueio da licença alcançam ambos. Uma renovação ou retomada geral não reativa tarefas canceladas.
- Aceitação, entrega, incerteza, falha e cancelamento permanecem distintos. Recibos reais e confirmações tardias são associados ao identificador original. Incerteza impede repetição automática daquele convite, mantendo os demais elegíveis.
- Consultar participantes não autoriza mensagens privadas. Consentimento, bloqueios, silenciamento e pedidos de não receber continuam sendo reavaliados no momento da submissão. LIDs sem vínculo comprovado permanecem sem telefone.
- O acesso ao módulo requer usuário ativo com visibilidade de todas as campanhas e permissões de visualização de campanhas, contatos, grupos e conexão. Cada ação exige ainda sua permissão específica existente. Perfis limitados às próprias campanhas não recebem os dados globais importados. O usuário que inicia/retoma uma execução é registrado e suas permissões são verificadas novamente antes de enviar.

## Dados, atualização e recuperação

1. Encerre os dois programas antigos, inclusive pela bandeja. **Não execute a Automação independente junto do aplicativo integrado.** O instalador verifica as janelas dos aplicativos antes de atualizar.
2. Antes de instalar, guarde uma cópia das pastas completas `%APPDATA%\Mega Disparos` e `%APPDATA%\Automação Comunidade`, caso existam. A primeira pode ter outro local em instalações configuradas. Use Configurações → Abrir pasta dos dados para localizar. Credenciais protegidas são privadas e dependem do mesmo usuário do Windows; não envie essa cópia a terceiros.
3. Instale o novo `Kenned-Code-Disparos-Setup-x64.exe` na instalação existente. Não remova os dados do aplicativo. O identificador técnico de atualização é preservado.
4. Na primeira execução atualizada, o banco principal existente ganha um snapshot SQLite verificado em `backups/antes-integracao-comunidade-*.sqlite` antes de inicializar o módulo.
5. Se existir `%APPDATA%\Automação Comunidade\automacao-comunidade.sqlite`, é criado um snapshot consistente somente de leitura em `backups/automacao-original-*.sqlite`, incluindo registros confirmados no WAL. O banco original permanece intacto. Após importar, a entrada de inicialização automática do aplicativo independente é desativada no Windows; as preferências gerais do Disparo continuam valendo. O módulo importa para `community/automacao-comunidade.sqlite`, sem misturar seus IDs com os do Disparo.
6. A importação preserva ambos os ambientes, modelos, cadastros, campanhas, execuções, históricos e o registro operacional de convites. Execuções importadas ficam **pausadas**. Submissões interrompidas com possível envio ficam incertas. Revise e retome explicitamente com um usuário autorizado.
7. Se a instalação independente usava outra pasta ou computador, faça um backup `.sqlite` nela e use Automação → Configurações → **Importar / restaurar Automação**. A restauração exige `RESTAURAR`, cria backup anterior e preserva as proteções operacionais. Não importa credenciais de WhatsApp.
8. Os backups de campanhas/mídias do Disparo continuam em Configurações. O backup da Automação fica no próprio painel e inclui seu controle contra reenvios. Para uma cópia integral recuperável, guarde a pasta completa do aplicativo com ele encerrado. Não trate um backup só de um módulo como cópia do outro.
9. Para voltar: encerre o aplicativo integrado, reinstale o instalador anterior e restaure **a cópia completa feita antes da atualização** na pasta original. O banco original da Automação permanece disponível para seu aplicativo anterior; não houve fusão destrutiva. Não rode duas instalações para o mesmo número ao mesmo tempo.

## Arquivos principais

| Caminho | Função |
|---|---|
| `src/backend/service.cjs` | Composição dos módulos, RPC, backup, licença, parada geral, modo e ciclo de vida |
| `src/community/integration.cjs` | Adaptação ao backend principal, importação e permissões |
| `src/community/shared-adapter.cjs` | Fachada da única sessão e acesso à fila central |
| `src/community/backend/service.cjs` | Campanhas/contatos/modelos/histórico da Automação adaptados |
| `src/community/core/` | SQLite, regras de convites, fila persistente e deduplicação preservados |
| `src/adapters/whatsapp.cjs` | Consulta real de participantes no cliente existente, sem conversão fictícia de LID |
| `src/adapters/simulated.cjs` | Participantes fictícios exclusivamente na simulação existente |
| `src/core/scheduler.cjs` | Cancelamento de entradas externas e espaçamento coordenado |
| `src/ui/community-panel.js`, `src/community/ui/` | Painel, ponte local e componentes do módulo |
| `src/ui/app.js`, `navigation.js`, `index.html`, `styles.css` | Navegação, tema, isolamento e bloqueio por licença |
| `src/main.cjs`, `src/preload.cjs` | Localização restrita do banco antigo e RPC permitido |
| `scripts/installer.nsi` | Atualização no aplicativo existente e exigência de fechar os programas antigos |
| `test/community-*.test.cjs`, `scripts/test-community-ui.cjs` | Regressões de regras, persistência, migração, arbitragem e interface |

## Limites de validação

Os testes desta integração usam SQLite real, componentes reais da interface e adaptadores/recibos controlados ou o modo de simulação. **Não há envio para números reais durante esses testes.** Eles não comprovam autenticação de uma conta WhatsApp real nem recebimento em celular. Não há sessão de cliente ou ambiente Windows do usuário neste computador.

O instalador Windows pode ser compilado e seu conteúdo inspecionado no Linux, mas a execução da instalação, atualização, DPAPI, bandeja e integração real precisa de homologação em Windows 10/11 antes da distribuição geral. O relatório da entrega separa o que foi executado das pendências. Não foi configurado um serviço para empurrar atualizações automaticamente a todas as instalações.
