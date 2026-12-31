(function () {
  "use strict";
  const cfg = window.PEI_SUPABASE_CONFIG || {};
  const ADMIN_USER_ID = "544e5c9a-84e8-4931-9577-0c2833f3fe34";
  const app = document.getElementById("peiApp");
  const screen = document.getElementById("authScreen");
  const form = document.getElementById("authForm");
  const emailInput = document.getElementById("authEmail");
  const passwordInput = document.getElementById("authPassword");
  const submit = document.getElementById("authSubmit");
  const message = document.getElementById("authMessage");
  let client = null;
  let currentUser = null;

  function showMessage(text, success) {
    message.textContent = text || "";
    message.classList.toggle("success", !!success);
  }
  function safe(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  }
  async function getAccessToken() {
    if (!client) throw new Error("A autenticação ainda não foi inicializada.");
    const {data,error} = await client.auth.getSession();
    if (error || !data.session?.access_token) throw new Error("Sua sessão expirou. Entre novamente.");
    return data.session.access_token;
  }
  window.PEI_AUTH = { getAccessToken };

  async function adminRequest(action, values) {
    const token = await getAccessToken();
    const response = await fetch(cfg.url.replace(/\/$/,"") + "/functions/v1/admin-manage-users", {
      method:"POST",
      headers:{"Content-Type":"application/json","Authorization":"Bearer "+token,"apikey":cfg.anonKey},
      body:JSON.stringify(Object.assign({action}, values || {}))
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "Falha na operação administrativa.");
    return payload;
  }

  function addNavigation(user) {
    const nav = document.querySelector(".top nav");
    if (!nav) return;
    nav.querySelectorAll("[data-auth-control]").forEach(el => el.remove());
    if (user.id === ADMIN_USER_ID) {
      const admin = document.createElement("button");
      admin.type = "button"; admin.className = "auth-nav-button"; admin.textContent = "Gerenciar usuários";
      admin.dataset.authControl = "admin"; admin.addEventListener("click", openAdminDialog); nav.appendChild(admin);
    }
    const logout = document.createElement("button");
    logout.type = "button"; logout.className = "auth-nav-button"; logout.textContent = "Sair";
    logout.dataset.authControl = "logout";
    logout.addEventListener("click", async () => {
      if (!confirm("Deseja encerrar sua sessão?")) return;
      logout.disabled = true;
      const {error} = await client.auth.signOut();
      if (error) { logout.disabled = false; alert("Não foi possível sair: "+error.message); return; }
      location.reload();
    });
    nav.appendChild(logout);
  }

  function openAdminDialog() {
    let dialog = document.getElementById("peiAdminDialog");
    if (!dialog) {
      dialog = document.createElement("dialog");
      dialog.id = "peiAdminDialog"; dialog.className = "auth-dialog";
      dialog.innerHTML = '<div class="auth-dialog-head"><div><small>ADMINISTRAÇÃO</small><h2>Gerenciar usuários</h2></div><button type="button" id="peiAdminClose" class="auth-nav-button">Fechar</button></div><div class="auth-dialog-body"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><strong>Contas cadastradas</strong><button type="button" id="peiAdminRefresh" class="auth-nav-button">Atualizar</button></div><div id="peiAdminUsers">Carregando usuários…</div></div><form id="peiAdminForm" class="auth-admin-form"><div class="wide"><strong>Adicionar usuário</strong></div><div class="wide"><label for="peiNewName">Nome</label><input id="peiNewName" maxlength="100" placeholder="Nome do professor (opcional)"></div><div class="wide"><label for="peiNewEmail">E-mail</label><input id="peiNewEmail" type="email" required maxlength="254"></div><div><label for="peiNewPassword">Senha inicial</label><input id="peiNewPassword" type="password" required minlength="8" maxlength="128"></div><div><label for="peiNewConfirm">Confirmar senha</label><input id="peiNewConfirm" type="password" required minlength="8" maxlength="128"></div><p id="peiAdminMessage" class="auth-dialog-message wide" role="status"></p><div class="wide" style="display:flex;justify-content:flex-end"><button id="peiAdminCreate" type="submit" class="btn primary">Criar usuário</button></div></form>';
      document.body.appendChild(dialog);
      dialog.querySelector("#peiAdminClose").addEventListener("click", () => dialog.close());
      dialog.querySelector("#peiAdminRefresh").addEventListener("click", refreshUsers);
      dialog.querySelector("#peiAdminUsers").addEventListener("click", async event => {
        const edit = event.target.closest("[data-edit]");
        const remove = event.target.closest("[data-delete]");
        if (edit) {
          const fullName = prompt("Nome:", edit.dataset.name || ""); if (fullName === null) return;
          const email = prompt("E-mail:", edit.dataset.email || ""); if (email === null) return;
          const password = prompt("Nova senha (deixe em branco para manter):"); if (password === null) return;
          if (password && password.length < 8) { alert("A senha deve ter pelo menos 8 caracteres."); return; }
          try { await adminRequest("update",{userId:edit.dataset.edit,fullName,email,...(password?{password}:{})}); alert("Usuário atualizado."); await refreshUsers(); }
          catch (error) { alert(error.message); }
        }
        if (remove) {
          if (!confirm("Excluir definitivamente o acesso de "+remove.dataset.email+"?")) return;
          try { await adminRequest("delete",{userId:remove.dataset.delete}); alert("Acesso excluído."); await refreshUsers(); }
          catch (error) { alert(error.message); }
        }
      });
      dialog.querySelector("#peiAdminForm").addEventListener("submit", async event => {
        event.preventDefault();
        const name = dialog.querySelector("#peiNewName").value.trim();
        const email = dialog.querySelector("#peiNewEmail").value.trim();
        const password = dialog.querySelector("#peiNewPassword").value;
        const confirmPassword = dialog.querySelector("#peiNewConfirm").value;
        const status = dialog.querySelector("#peiAdminMessage");
        if (password !== confirmPassword) { status.textContent = "As senhas não coincidem."; return; }
        const button = dialog.querySelector("#peiAdminCreate"); button.disabled = true; status.textContent = "Criando conta…";
        try {
          const token = await getAccessToken();
          const response = await fetch(cfg.url.replace(/\/$/,"") + "/functions/v1/admin-create-user", {
            method:"POST", headers:{"Content-Type":"application/json","Authorization":"Bearer "+token,"apikey":cfg.anonKey},
            body:JSON.stringify({email,password,fullName:name})
          });
          const result = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(result.error || "Não foi possível criar a conta.");
          event.target.reset(); status.textContent = "Conta criada. Entregue a senha inicial por canal privado.";
        } catch (error) { status.textContent = error.message; }
        finally { button.disabled = false; }
      });
    }
    dialog.showModal(); refreshUsers();
  }

  async function refreshUsers() {
    const box = document.getElementById("peiAdminUsers");
    if (!box) return;
    box.textContent = "Carregando usuários…";
    try {
      const result = await adminRequest("list");
      if (!result.users?.length) { box.textContent = "Nenhuma conta cadastrada."; return; }
      box.innerHTML = result.users.map(user => {
        const last = user.lastSignInAt ? new Date(user.lastSignInAt).toLocaleString("pt-BR") : "Nunca acessou";
        const status = user.emailConfirmed ? "Ativo" : "E-mail não confirmado";
        return '<article class="auth-user"><div><strong>'+safe(user.fullName || "Usuário sem nome")+(user.isAdmin?' · ADMINISTRADOR':'')+'</strong><small>'+safe(user.email)+' · '+status+' · Último acesso: '+safe(last)+'</small></div>'+(user.isAdmin?'':'<div class="auth-user-actions"><button type="button" data-edit="'+safe(user.id)+'" data-email="'+safe(user.email)+'" data-name="'+safe(user.fullName)+'">Editar / redefinir senha</button><button type="button" class="danger" data-delete="'+safe(user.id)+'" data-email="'+safe(user.email)+'">Excluir</button></div>')+'</article>';
      }).join("");
    } catch (error) { box.textContent = error.message; }
  }

  async function enter(user) {
    currentUser = user;
    app.hidden = false;
    screen.hidden = true;
    addNavigation(user);
  }

  async function init() {
    if (!window.supabase?.createClient || !cfg.url || !cfg.anonKey) {
      showMessage("Configuração do Supabase não encontrada. Verifique supabase-config.js.");
      submit.disabled = true; return;
    }
    client = window.supabase.createClient(cfg.url,cfg.anonKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
    const {data,error} = await client.auth.getSession();
    if (error) { showMessage(error.message); return; }
    if (data.session?.user) await enter(data.session.user);
    else { app.hidden = true; screen.hidden = false; }
    client.auth.onAuthStateChange((event,session) => {
      if (event === "SIGNED_OUT") location.reload();
      if (event === "SIGNED_IN" && session?.user && !currentUser) enter(session.user);
    });
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!client) return;
    submit.disabled = true; submit.textContent = "Validando…"; showMessage("");
    try {
      const {data,error} = await client.auth.signInWithPassword({email:emailInput.value.trim(),password:passwordInput.value});
      if (error) throw error;
      await enter(data.user);
    } catch (error) { showMessage(error.message === "Invalid login credentials" ? "E-mail ou senha incorretos." : error.message); }
    finally { submit.disabled = false; submit.textContent = "Entrar"; }
  });
  init();
})();
