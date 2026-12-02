# Entrega integrada — Kenned Code Disparos + Automação Comunidade

Data: 02/12/2026, referência America/Sao_Paulo.

A implementação está integrada ao Disparo, com um executável, uma inicialização e a mesma sessão de WhatsApp. Há painéis separados e dados operacionais próprios para cada módulo. **O pacote deve passar por homologação no Windows antes de liberação geral.** Não foi publicado um atualizador automático para computadores de clientes.

## O que foi entregue

- Painel de Disparos e painel Automação, com navegação, tema e componentes padronizados.
- Conexão, sessão, autenticação no WhatsApp, reconexão e configuração geral comuns. Nenhum segundo cliente Baileys foi incluído.
- Campanhas de convites, participantes, contatos autorizados, modelos, histórico, intervalos e controles de repetição da Automação preservados.
- Envios coordenados pelo scheduler principal, com origem identificada, exclusão mútua, cancelamento de entradas e conferência final de permissões.
- Parada por campanha/módulo e parada geral, sem confundir os escopos. Bloqueio de licença aplicado ao backend do módulo integrado.
- Importação do banco da Automação anterior, backup consistente e original intacto. Registros de convites aceitos ou incertos continuam impedindo repetição automática. Execuções antigas são pausadas para revisão.
- Consulta de participantes adaptada ao cliente principal, com tratamento de LID, ausência de telefone e identidade conflitante.
- Instalador na identidade de atualização do Disparo, sem incorporar executável ou sessão do outro programa. Modelos, campanhas, contatos e mídias existentes do Disparo permanecem na pasta original.
- Fontes, testes, instruções de atualização e recuperação, relatório e cópia das fontes anteriores à integração.

## Problemas de integração tratados

1. **Duas conexões independentes:** o código original da Automação criava seu próprio adaptador e ciclo de conexão. Foi substituído por uma fachada do adaptador principal. O código de conexão independente não é carregado pelo aplicativo integrado. Após importar, o aplicativo também solicita ao Windows a desativação da inicialização automática da Automação independente. Essa chamada é coberta por teste controlado; a alteração efetiva do registro precisa da homologação Windows.
2. **Filas concorrentes:** a Automação submetia diretamente pelo próprio cliente. Agora obtém um turno da fila central. A pausa ou expiração enquanto aguarda a vez impede submissão posterior. Identificadores e registros de incerteza continuam persistentes.
3. **Esquemas e IDs conflitantes:** os bancos possuem estruturas diferentes. A adaptação conserva o banco da Automação em `community/`, evitando colisões com os registros do Disparo. Não é feita uma fusão destrutiva de tabelas.
4. **Ausência de autorização de usuário nos trabalhos legados:** a instalação antiga não tinha os mesmos perfis do Disparo. As execuções importadas ficam pausadas; a retomada associa um usuário do Disparo e valida suas permissões novamente ao enviar.
5. **Eventos e DOM duplicados:** a interface original tem seletores globais próprios. O documento local do painel foi isolado; não é remontado a cada atualização. Os encaminhamentos de eventos da fachada são removidos ao trocar de adaptador/encerrar.
6. **Preferências não salvas no primeiro teste de interface integrado:** o teste identificou uma seleção sem `name` e a falta da permissão de formulário no documento isolado. Ambos foram corrigidos; gravação de preferências e modelos foi conferida com backend SQLite real.
7. **Regressão detectada durante o desenvolvimento:** registrar todas as respostas privadas no relógio de espaçamento das campanhas afetou um teste de recuperação de alertas. O controle foi separado, mantendo a coordenação dos convites sem alterar o comportamento de envio privado existente. A suíte completa foi repetida sem falhas.

8. **Importação dependente do modo:** na revisão final, um marcador salvo por ambiente permitiria repetir a importação ao abrir uma partição vazia, sobrescrevendo modelos recém-criados. O marcador agora é global ao banco, a importação automática exige base vazia e ocorre uma única vez; o teste de reinicialização com modelos novos passou.

Essas são causas observadas nesta integração. Não representam diagnóstico comprovado de eventuais problemas antigos de uma sessão WhatsApp de cliente que não está disponível aqui.

## Verificações realmente executadas

| Verificação | Resultado | Ambiente e limite |
|---|---|---|
| `npm test` | **1.599 testes passaram, 0 falharam**, em 121 arquivos | Código real, SQLite, fixtures e transportes controlados; não é recebimento no celular |
| Testes novos da Automação | **109 testes** incluídos nos 1.599: 18 regras/modelos, 31 banco/backup, 50 fila, 10 integração | Consentimento, repetição, intervalo, incerteza, persistência, importação e compartilhamento |
| Desktop do projeto | **9 fluxos passaram** | Fachada das APIs nativas: instância única, IPC, bandeja, rede/suspensão, áudio, licença e relógio. Não é Windows físico |
| `node scripts/test-community-ui.cjs` | **Passou** | Chromium real + interface do produto + backend real + SQLite; conexão simulada |
| `DISPLAY=:88 node scripts/test-community-electron.cjs` | **Passou** | Electron real no Linux, preload, IPC, worker e SQLite reais; dois painéis, consulta de participantes, gravação de modelo, editor preservado e estado comum |
| `node scripts/check.cjs` | **Passou** | Sintaxe de fontes, testes e scripts |
| `git diff --check` | **Passou** | Sem erros de espaços no patch |
| Criação do instalador Windows e inspeção do ASAR | Ver `empacotamento.json` e `build-windows.log` | Compilação no Linux; execução do instalador no Windows continua pendente |

Os testes de integração conferiram especificamente: desconectar/reconectar a única sessão simulada e refletir o mesmo estado nos dois módulos; grupos iguais; identidade ambígua sem telefone inventado; importação de ambos os ambientes; banco original intacto; ledger preservado após limpar histórico e reiniciar; bloqueio de perfis não autorizados; parada local versus global; expiração; submissão cancelada enquanto aguardava o transporte; incerteza liberando outros trabalhos; confirmação tardia; e número estável de listeners ao trocar o adaptador.

## Evidências incluídas

- `evidencias/tests-completos.log`: execução completa da suíte final sem falhas.
- `evidencias/community-integration.log`, `community-queue.log`, `community-models.log`, `community-store.log`.
- `evidencias/interface-chromium.log` e `interface-electron-linux.log`.
- `evidencias/painel-automacao.png` e `electron-integrado-linux.png`: telas com dados explicitamente fictícios.
- `evidencias/check-sintaxe.log`, `desktop.log`, `build-windows.log` e `empacotamento.json`.
- `SHA256SUMS.txt`: hashes dos arquivos de distribuição.

## O que não foi validado

- **Nenhuma mensagem real foi enviada**, conforme a instrução de testes isolados/simulações. Não houve teste de QR, autenticação de conta real, entrega ou leitura em celular real.
- Não há acesso ao banco, mídias ou sessão do computador do usuário. A migração foi testada com banco legado de teste, com autorização e histórico operacional representativos.
- Não foi executado o instalador, a atualização ou a proteção DPAPI em Windows 10/11 nesta máquina Linux. Os testes nativos com fachada e a inspeção do pacote não substituem essa homologação.
- A licença real existente não foi ativada/alterada por este trabalho. O caminho e o mecanismo existentes foram preservados; os testes usam licença de fixture somente no ambiente de teste, excluído do instalador.
- A versão é distribuída como instalador manual. Não foi acionado rollout automático, envio para clientes, publicação no Drive ou mudança do servidor de licenças.

## Antes de distribuir para todos

Instale primeiro em um Windows de teste; confira atualização sobre uma instalação existente com cópia recuperável dos dados; abra os dois painéis; verifique a importação pausada; conecte uma conta de teste na área comum; e valide a consulta dos participantes e o envio aceito/entregue somente a destinatários de teste autorizados. Mantenha o aplicativo Automação Comunidade independente encerrado. Não considere o pacote homologado para todos os clientes enquanto essa etapa estiver pendente.

As instruções detalhadas e a relação de arquivos alterados estão em `INTEGRACAO-COMUNIDADE.md` e no código-fonte.
