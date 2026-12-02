'use strict';
// One delegated helper for mouse, keyboard and touch. No per-button listeners,
// no form replacement and no actions are submitted while help mode is active.
(function initActionHelp(global) {
  const descriptions = {
    'license-refresh':'Consulta o serviço de licenciamento e atualiza a situação da licença.',
    'license-resume':'Revisa e desbloqueia o sistema após uma licença válida, sem iniciar campanhas antigas.',
    'license-open':'Abre os dados e a ativação da licença.',
    'source-approve':'Aprova esta publicação para os próximos conteúdos da campanha, sem iniciar disparos.',
    'reminders-activate':'Ativa este lembrete conforme seu horário, repetição e destinatário autorizado.',
    'reminders-pause':'Pausa os próximos avisos deste lembrete, preservando o cadastro.',
    'reminders-resume':'Retoma este lembrete conforme a programação salva, sem acumular todos os avisos perdidos.',
    'opportunity-pause':'Interrompe os próximos envios de oportunidades e preserva os registros.',
    'opportunity-pause-workflow':'Interrompe as filas de oportunidades, incluindo tarefas ainda pendentes.',
    reconnect:'Restabelece a conexão com o WhatsApp e verifica a prontidão da sessão.',
    connect:'Conecta o WhatsApp usando a sessão existente ou mostra a autenticação necessária.',
    disconnect:'Desconecta o WhatsApp por escolha manual; a recuperação automática ficará suspensa.',
    connection:'Abre o estado da sessão e as opções de conectar, desconectar e recuperar o WhatsApp.',
    'test-connection':'Verifica a prontidão da sessão sem enviar uma campanha.',
    'stop-all':'Interrompe as filas e bloqueia novos envios automáticos até uma retomada explícita.',
    'resume-automation':'Desbloqueia as automações após sua confirmação; campanhas antigas exigem revisão.',
    'new-campaign':'Cria um rascunho de campanha. Nenhuma mensagem é enviada ao criar.',
    'edit-campaign':'Abre o conteúdo, os destinos e a programação desta campanha para edição.',
    'new-whatsapp-qr':'Guarda a sessão criptografada atual, interrompe os envios dos dois módulos e solicita uma nova vinculação sem apagar seus cadastros ou a licença.',
    'delete-campaign':'Exclui esta campanha e as capturas e oportunidades associadas, após sua confirmação.',
    activate:'Mostra o resumo e inicia o envio da campanha após sua confirmação.',
    'confirm-activation':'Confirma os destinos e horários revisados e autoriza a campanha.',
    'send-now':'Solicita uma rodada imediata desta campanha e apresenta o resumo antes de enviar.',
    'save-campaign':'Grava o rascunho, os conteúdos, os destinos e a programação preenchidos.',
    'save-template':'Grava o conteúdo e as mídias como um modelo reutilizável, sem iniciar envios.',
    'apply-template':'Aplica o modelo escolhido ao rascunho atual para revisão.',
    'use-template':'Cria um rascunho a partir deste modelo, sem iniciar a campanha.',
    'new-template':'Cria um modelo com nome, texto e mídias para reutilizar em campanhas.',
    'edit-template':'Abre este modelo para alterar o nome e seus conteúdos.',
    'duplicate-template':'Cria uma cópia independente do modelo, preservando o original.',
    'delete-template':'Remove somente este modelo após a confirmação; mídias em uso continuam protegidas.',
    'preview-template':'Mostra o texto e as mídias deste modelo antes de utilizá-lo.',
    pause:'Suspende os próximos envios desta campanha, preservando o progresso já registrado.',
    resume:'Revisa e retoma esta campanha conforme seus dias, horários e intervalos.',
    preview:'Mostra o conteúdo, os destinos e a programação antes de ativar.',
    duplicate:'Cria uma cópia desativada do registro, mantendo o original.',
    'add-text':'Acrescenta uma mensagem de texto à sequência da campanha.',
    'add-media':'Seleciona imagens, vídeos ou documentos já salvos na biblioteca.',
    'replace-media':'Substitui o arquivo deste item e preserva a legenda para revisão.',
    'import-editor-media':'Copia arquivos para a biblioteca e os adiciona ao rascunho da campanha.',
    'import-media':'Copia os arquivos escolhidos para a pasta de mídias gerenciada pelo aplicativo.',
    'confirm-media':'Adiciona ou substitui os arquivos selecionados no rascunho, sem enviar.',
    'item-up':'Move este conteúdo uma posição para cima na sequência.',
    'item-down':'Move este conteúdo uma posição para baixo na sequência.',
    'item-remove':'Retira este conteúdo do rascunho; não apaga mensagens já enviadas.',
    'editor-preview':'Mostra uma prévia do rascunho sem começar os envios.',
    'back-editor':'Volta à edição preservando o rascunho e a posição do formulário.',
    'refresh-groups':'Consulta os grupos reais da sessão conectada e atualiza a lista.',
    'sync-groups':'Sincroniza os grupos disponíveis na conta conectada.',
    'select-all':'Seleciona todos os itens indicados nesta lista; confira o contador antes de confirmar.',
    'deselect-all':'Remove a seleção atual desta lista sem apagar os registros.',
    'select-groups':'Abre a seleção dos grupos usados por este recurso.',
    'clear-groups':'Desmarca os grupos desta seleção sem excluí-los da conta.',
    'select-page-offers':'Seleciona somente as ofertas exibidas nesta página de resultados.',
    'delete-media':'Confirma a exclusão desta mídia e informa vínculos que impedem removê-la.',
    'delete-selected':'Revisa e exclui os arquivos selecionados, protegendo os que estão em uso.',
    'confirm-delete-media':'Confirma a exclusão revisada dos arquivos elegíveis da biblioteca.',
    'export-history':'Salva os registros de envio para consulta no computador.',
    'export-diagnostics':'Salva os diagnósticos selecionados, omitindo credenciais.',
    'export-options':'Escolhe entre exportar ofertas selecionadas ou todos os resultados filtrados.',
    'export-reports':'Salva os resultados operacionais do período selecionado.',
    'export-cleanup':'Exporta os registros antes de confirmar sua limpeza.',
    'clear-history':'Mostra o que será removido e exige a confirmação antes de limpar históricos.',
    'cleanup-history':'Limpa o histórico consultável sem apagar o controle que evita envios duplicados.',
    'cleanup-base':'Revisa a exclusão da base de ofertas capturadas, separada do histórico de buscas.',
    backup:'Cria um backup recuperável dos dados, configurações e mídias permitidos.',
    restore:'Restaura um backup após confirmação e preserva uma cópia dos dados atuais.',
    'open-data':'Abre a pasta local de dados do aplicativo neste computador.',
    'test-alert':'Envia um alerta de teste aos responsáveis configurados; consulte a confirmação na fila.',
    'test-recipient':'Testa o envio para este responsável e mostra o resultado individual.',
    'retry-alert':'Solicita nova tentativa controlada do alerta, respeitando o resultado anterior.',
    'silence-alert':'Interrompe o som deste incidente; o aviso permanece até a recuperação.',
    'incident-details':'Abre os detalhes deste incidente e a orientação para recuperá-lo.',
    'test-sound':'Reproduz o som configurado com o volume e os limites do Windows.',
    'import-audio':'Copia um arquivo de áudio compatível para usar nos alertas.',
    'test-capture':'Aguarda uma publicação nova no grupo selecionado para verificar a captura.',
    'sync-now':'Consulta o histórico que a integração disponibilizar, respeitando o período escolhido.',
    'resume-new':'Cria uma campanha e retoma a captura somente a partir da retomada, salvo importação explícita.',
    'resume-link':'Vincula o grupo a uma campanha existente e retoma a captura autorizada.',
    'keep-paused':'Mantém a importação deste grupo pausada, sem criar outra campanha.',
    'filter-publications':'Aplica os filtros à lista de publicações capturadas deste grupo.',
    'retry-media':'Tenta novamente obter a mídia desta publicação sem duplicar o item.',
    'import-history':'Importa apenas o período histórico explicitamente selecionado, quando disponível.',
    'private-open':'Prepara uma mensagem privada para o participante identificado nesta oportunidade.',
    'private-chat':'Abre a conversa do participante no WhatsApp, sem enviar automaticamente.',
    'private-history':'Mostra as tentativas e os resultados reais do contato privado desta oportunidade.',
    'private-reconcile':'Consulta os comprovantes disponíveis de um envio incerto, sem reenviá-lo.',
    'private-retry':'Solicita um reenvio manual após avisar sobre o risco de duplicação.',
    'message-opportunity':'Cria ou abre uma oportunidade a partir desta mensagem capturada, para revisão.',
    'manual-item-send':'Envia o item selecionado somente para os destinos configurados e autorizados.',
    'manual-item-preview':'Mostra o texto, as mídias e os destinos do item selecionado.',
    'campaign-send':'Envia o anúncio selecionado para os destinos autorizados da campanha.',
    outside:'Registra que você já respondeu por fora e cancela a resposta automática pendente.',
    approve:'Autoriza o envio desta oportunidade após as verificações de identidade e limites.',
    reject:'Recusa esta oportunidade e cancela tarefas que ainda não foram submetidas.',
    mute:'Silencia este contato e impede novos contatos automáticos enquanto o bloqueio estiver ativo.',
    reactivate:'Reabre o acompanhamento; validade e limites continuam sendo verificados.',
    evaluate:'Avalia os pedidos e bloqueios sem enviar automaticamente novas mensagens.',
    'offer-detail':'Abre a oferta e os dados de origem disponíveis.',
    original:'Mostra a mensagem de origem e sua identificação disponível.',
    origins:'Lista todas as mensagens e grupos associados a este pedido.',
    'uptime-test':'Registra um relatório de teste para os destinatários salvos e acompanha o resultado.',
    'uptime-refresh':'Atualiza os dados do monitoramento sem iniciar um relatório automático.',
    'messages-cancel':'Ignora o resultado da consulta atual; não altera a base capturada.',
    'copy-contact':'Copia o telefone disponível do contato sem iniciar uma conversa.',
    'copy-diagnostic':'Copia os detalhes técnicos para diagnóstico, sem credenciais.',
    'copy-trace':'Copia o percurso desta operação para localizar a etapa de eventual falha.',
    'view-trace':'Mostra o recebimento, processamento, fila e confirmação desta operação.',
    'new-contact':'Abre um cadastro de contato para revisão e classificação.',
    'edit-contact':'Altera os dados e as categorias deste contato.',
    'delete-contact':'Remove este cadastro após confirmação, sem apagar mensagens no WhatsApp.',
    'contact-intake-dismiss':'Dispensa a pendência deste novo contato sem cadastrá-lo automaticamente.',
    'new-user':'Cria um usuário e define suas permissões de acesso.',
    'edit-user':'Altera o cadastro e as permissões deste usuário.',
    'delete-user':'Revisa a remoção do acesso deste usuário, preservando as proteções do último dono.',
    'reset-user':'Inicia a recuperação segura do acesso deste usuário.',
    'new-role':'Cria um perfil de acesso com permissões definidas individualmente.',
    'edit-role':'Altera as permissões deste perfil de acesso.',
    'delete-role':'Remove o perfil quando ele não estiver vinculado a usuários.',
    'new-recipient':'Cadastra um responsável autorizado para receber avisos ou listas.',
    'edit-recipient':'Altera os dados deste responsável e a disponibilidade para receber avisos.',
    'delete-recipient':'Remove este responsável das opções de destinatários.',
    'license-open':'Abre a ativação e a situação da licença, sem alterar seus dados.',
    'open-support':'Abre o WhatsApp do desenvolvedor somente após este clique, sem enviar mensagem.',
    'toggle-more-tools':'Mostra ou recolhe as ferramentas de atendimento, conteúdo, automação e diagnóstico.',
    'toggle-sidebar':'Recolhe ou expande a largura do menu lateral, preservando suas opções.',
    'toggle-theme':'Alterna o tema claro e escuro e salva a preferência.',
    'window-minimize':'Minimiza a janela; as automações dependem de o aplicativo continuar em execução.',
    logout:'Encerra seu acesso à interface sem apagar os dados locais.',
    account:'Abre suas informações de usuário e opções de acesso.',
    'auth-login':'Abre o formulário de entrada do usuário autorizado.',
    'auth-recovery':'Abre as opções de recuperação segura do acesso.',
    'save-password':'Atualiza sua senha de acesso após a validação do formulário.',
    'publish':'Publica somente os anúncios revisados e aprovados para a vitrine.',
    withdraw:'Retira imediatamente este anúncio da exibição pública.',
    'close-modal':'Fecha esta janela; alterações de formulário podem exigir confirmação.',
    'close-editor':'Volta à lista após revisar alterações não salvas.',
    'back-list-options':'Volta às opções da lista mantendo os filtros selecionados.',
    'confirm-list':'Confirma a prévia e os destinatários da lista antes de criar os envios.',
    'retry-list-delivery':'Revisa uma tentativa de envio desta lista antes de repeti-la.',
    'refresh-list-delivery':'Atualiza o resultado individual dos envios desta lista.',
    'simulation-command':'Executa um teste somente no modo de simulação, sem mensagens reais.',
    'send-simulation':'Executa o comando na simulação, mantendo as verificações de permissão.',
    'save-review':'Grava a revisão desta oferta sem inventar informações ausentes.',
    'recheck-destination':'Verifica novamente o acesso e a permissão de publicação deste grupo.',
    'pending-reviews':'Mostra os resultados incertos que exigem revisão antes de qualquer reenvio.',
    reconcile:'Consulta o estado do envio anterior sem submeter outra mensagem.',
    'manual-retry':'Solicita nova tentativa manual após revisar o resultado e eventual duplicação.'
  };
  const navigation = { dashboard:'Abre o painel de conexão, campanhas e atividades.',campaigns:'Abre a criação, edição e acompanhamento das campanhas.',sources:'Abre a captura das publicações do grupo de origem.',buscas:'Abre a pesquisa de ofertas e mensagens capturadas.',groups:'Abre os grupos disponíveis e suas autorizações.',settings:'Abre as configurações do aplicativo.',license:'Abre a situação e a ativação da licença.',opportunities:'Abre os pedidos dos grupos e os resultados dos contatos.',contacts:'Abre os contatos e as pendências de novos interessados.',library:'Abre a biblioteca de mídias e modelos.',uptime:'Abre o monitoramento periódico e seus destinatários.',dailyReports:'Abre o relatório diário, seus horários e os destinatários autorizados.',alerts:'Abre os responsáveis e os resultados dos alertas.',reminders:'Abre os lembretes recorrentes e seus avisos.',history:'Abre o histórico dos envios e seus estados reais.',diagnostics:'Abre os detalhes técnicos e o rastreamento das falhas.',reports:'Abre os resultados operacionais dos envios.',users:'Abre o gerenciamento de usuários e permissões.' };
  function describe(input = {}) {
    if(input.help)return String(input.help);
    const raw=String(input.action||''), action=raw.replace(/^(?:opportunity|ops|library|buscas|source|reminders|vitrine|license|daily)-/,'');
    if(input.locked)return 'Recurso bloqueado pela licença. Abra Licença para consultar a situação e renovar.';
    if(raw==='navigate')return navigation[input.id]||'Abre a área selecionada do aplicativo.';
    if(descriptions[raw])return descriptions[raw];
    if(descriptions[action])return descriptions[action];
    if(/(?:^|-)(?:next|catalog-next|result-next|page-next)$/.test(action))return 'Carrega a próxima página desta lista, sem repetir os resultados anteriores.';
    if(/(?:^|-)(?:prev|previous|catalog-previous|page-prev)$/.test(action))return 'Volta à página anterior desta lista.';
    if(/(?:^|-)(?:refresh|reload|synchronize|monitor-refresh)$/.test(action))return 'Atualiza os dados desta área e informa eventuais falhas de conexão.';
    if(input.type==='submit'&&input.formId==='license-activation-form')return 'Valida a chave no serviço de licenciamento e mostra o resultado da ativação.';
    if(/(?:^|-)(?:save|confirm-save)$/.test(action)||input.type==='submit')return /pesquis|buscar/i.test(input.label||'')?'Pesquisa os registros disponíveis usando os filtros preenchidos.':/entrar|acessar/i.test(input.label||'')?'Valida seu acesso e abre as áreas permitidas.':'Valida e grava os campos preenchidos; um erro de gravação será apresentado.';
    if(/(?:^|-)(?:ignore|ignorar|dismiss)$/.test(action))return 'Ignora este registro e interrompe as tarefas pendentes que forem aplicáveis.';
    if(/(?:^|-)(?:delete|remove|cancel)$/.test(action))return 'Revisa e remove o registro selecionado ou cancela a tarefa ainda não iniciada.';
    if(/(?:^|-)(?:open|detail|review|configure|edit)$/.test(action))return 'Abre os detalhes deste registro para consulta ou edição, conforme sua permissão.';
    if(/(?:^|-)(?:test|test-send)$/.test(action))return 'Executa um teste usando os destinos e as preferências salvos; confira o resultado registrado.';
    if(/(?:^|-)(?:tab|section|history)$/.test(action))return 'Mostra as informações da seção selecionada, preservando os registros.';
    if(/(?:^|-)(?:order-up|order-down|order)$/.test(action))return 'Altera a ordem deste conteúdo na sequência; confira a prévia antes de enviar.';
    if(/(?:^|-)(?:close|back|exit)$/.test(action))return 'Fecha esta visualização e volta à etapa anterior, sem iniciar envios.';
    const title=String(input.title||'').trim();
    if(title.length>25)return title;
    const label=String(input.label||'').replace(/\s+/g,' ').trim();
    return label?`Abre a ação “${label}” neste contexto. Revise os dados apresentados antes de confirmar.`:'Mostra a ação deste controle; confira os dados antes de confirmar.';
  }
  const api={describe};
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(!global.document)return;
  const document=global.document,selector='button,[role="button"],input[type="submit"],input[type="button"]';
  const tooltip=document.createElement('div');tooltip.id='kenned-action-help';tooltip.className='action-help-tooltip';tooltip.setAttribute('role','tooltip');tooltip.hidden=true;document.body.append(tooltip);
  const notice=document.createElement('div');notice.id='action-help-notice';notice.className='action-help-notice';notice.setAttribute('role','status');notice.hidden=true;notice.textContent='Ajuda ativada: toque nos botões para ler a descrição. A parada geral continua ativa.';document.body.append(notice);
  let current=null,enabled=false,frame=null,stopped=false;const roots=new Set(),pending=new Set();
  const metrics={decorated:0,batches:0};
  function input(node){return{action:node.dataset.action,id:node.dataset.id,label:node.textContent?.trim()||node.value||node.getAttribute('aria-label'),help:node.dataset.help,formId:node.form?.id||node.closest?.('form')?.id,title:node.getAttribute('title'),type:node.getAttribute('type'),locked:node.dataset.licenseLocked==='true'};}
  function decorate(node){if(!node?.matches?.(selector)||node.id==='action-help-toggle')return;const help=describe(input(node));if(node.title!==help)node.title=help;metrics.decorated++;}
  function processRoots(){frame=null;if(stopped)return;metrics.batches++;for(const root of roots){if(!root.isConnected)continue;if(root.matches?.(selector))pending.add(root);if(root.querySelectorAll)for(const node of root.querySelectorAll(selector)){if(pending.size>=4000)break;pending.add(node);}}roots.clear();let budget=200;for(const node of pending){pending.delete(node);if(node.isConnected)decorate(node);if(--budget<=0)break;}if(pending.size)frame=global.requestAnimationFrame(processRoots);}
  function enqueue(root){if(!root||root===tooltip||root===notice||tooltip.contains(root)||notice.contains(root))return;if(roots.size>=32){roots.clear();roots.add(document.body);}else roots.add(root);if(!frame)frame=global.requestAnimationFrame(processRoots);}
  function hide(){if(current){const parts=(current.getAttribute('aria-describedby')||'').split(/\s+/).filter(x=>x&&x!==tooltip.id);if(parts.length)current.setAttribute('aria-describedby',parts.join(' '));else current.removeAttribute('aria-describedby');}current=null;tooltip.hidden=true;}
  function show(node){if(!node||node.id==='action-help-toggle'||!node.isConnected)return;hide();decorate(node);current=node;tooltip.textContent=describe(input(node));tooltip.hidden=false;const parts=new Set((node.getAttribute('aria-describedby')||'').split(/\s+/).filter(Boolean));parts.add(tooltip.id);node.setAttribute('aria-describedby',[...parts].join(' '));const box=node.getBoundingClientRect(),tip=tooltip.getBoundingClientRect();tooltip.style.left=Math.max(8,Math.min(box.left,global.innerWidth-tip.width-8))+'px';tooltip.style.top=(box.bottom+tip.height+12<global.innerHeight?box.bottom+8:Math.max(8,box.top-tip.height-8))+'px';}
  function toggle(value){enabled=Boolean(value);const button=document.getElementById('action-help-toggle');button?.setAttribute('aria-pressed',String(enabled));document.body.classList.toggle('action-help-mode',enabled);notice.hidden=!enabled;hide();if(button)button.textContent=enabled?'Sair da ajuda':'?';}
  function onPointer(event){const node=event.target.closest?.(selector);if(node)show(node);}
  function onOut(event){if(current&&!current.contains(event.relatedTarget))hide();}
  function onFocus(event){const node=event.target.closest?.(selector);if(node)show(node);}
  function onClick(event){const node=event.target.closest?.(selector);if(!node)return;if(node.id==='action-help-toggle'){event.preventDefault();event.stopImmediatePropagation();toggle(!enabled);return;}if(enabled&&node.dataset.action!=='stop-all'){event.preventDefault();event.stopImmediatePropagation();show(node);}}
  function onKey(event){if(event.key==='Escape'){hide();if(enabled){event.preventDefault();event.stopImmediatePropagation();toggle(false);}}else if(event.key==='F1'){event.preventDefault();toggle(true);show(document.activeElement?.closest?.(selector));}}
  document.addEventListener('pointerover',onPointer,true);document.addEventListener('pointerout',onOut,true);document.addEventListener('focusin',onFocus,true);document.addEventListener('focusout',hide,true);document.addEventListener('click',onClick,true);document.addEventListener('keydown',onKey,true);global.addEventListener('resize',hide);document.addEventListener('scroll',hide,true);
  const observer=new MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes)if(node.nodeType===1)enqueue(node);if(current&&!current.isConnected)hide();});observer.observe(document.body,{childList:true,subtree:true});enqueue(document.body);
  Object.assign(api,{show,hide,toggle,get enabled(){return enabled;},metrics,stop(){stopped=true;observer.disconnect();if(frame)global.cancelAnimationFrame(frame);document.removeEventListener('pointerover',onPointer,true);document.removeEventListener('pointerout',onOut,true);document.removeEventListener('focusin',onFocus,true);document.removeEventListener('focusout',hide,true);document.removeEventListener('click',onClick,true);document.removeEventListener('keydown',onKey,true);document.removeEventListener('scroll',hide,true);global.removeEventListener('resize',hide);hide();tooltip.remove();notice.remove();roots.clear();pending.clear();}});
  global.KennedActionHelp=api;
})(typeof window==='object'?window:globalThis);
