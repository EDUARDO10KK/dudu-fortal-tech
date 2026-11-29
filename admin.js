const recoveryRequested = new URLSearchParams(window.location.hash.slice(1)).get("type") === "recovery";
const { supabase } = await import("./supabase-client.js");

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const authShell = $("#auth-shell");
const adminLayout = $("#admin-layout");
const authNotice = $("#auth-notice");
const dashboardNotice = $("#dashboard-notice");
const loginForm = $("#login-form");
const passwordUpdateForm = $("#password-update-form");
const productForm = $("#product-form");
const serviceForm = $("#service-form");
let recoveryMode = recoveryRequested;

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function setNotice(element, message, kind = "") {
  element.textContent = message;
  element.dataset.kind = kind;
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("pt-BR");
}

function statusLabel(status) {
  return ({ new: "Novo", contacted: "Em contato", completed: "Concluído" })[status] || status;
}

function showLogin(message = "", kind = "") {
  authShell.hidden = false;
  adminLayout.hidden = true;
  loginForm.hidden = recoveryMode;
  $("#reset-password").hidden = recoveryMode;
  passwordUpdateForm.hidden = !recoveryMode;
  if (message) setNotice(authNotice, message, kind);
}

function showPasswordRecovery() {
  recoveryMode = true;
  showLogin("Defina uma nova senha para sua conta.");
  $("#new-password").focus();
}

function showAdminMessage(message, kind = "") {
  setNotice(dashboardNotice, message, kind);
}

async function checkAdminAccess(session) {
  const { data, error } = await supabase
    .from("admin_users")
    .select("user_id")
    .eq("user_id", session.user.id)
    .maybeSingle();

  if (error) {
    console.error("Could not verify the administrator membership:", error);
    await supabase.auth.signOut();
    showLogin("Não foi possível verificar o acesso. Confira se o arquivo supabase-schema.sql já foi executado no Supabase.", "error");
    return false;
  }
  if (!data) {
    await supabase.auth.signOut();
    showLogin("Esta conta ainda não está autorizada como administradora.", "error");
    return false;
  }
  return true;
}

async function enterDashboard(session) {
  if (!(await checkAdminAccess(session))) return;
  authShell.hidden = true;
  adminLayout.hidden = false;
  $("#admin-email").textContent = session.user.email || "Administrador";
  showAdminMessage("");
  await showView("overview");
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $('button[type="submit"]', loginForm);
  button.disabled = true;
  setNotice(authNotice, "Verificando acesso...");

  try {
    const formData = new FormData(loginForm);
    const { data, error } = await supabase.auth.signInWithPassword({
      email: String(formData.get("email")).trim(),
      password: String(formData.get("password")),
    });
    if (error) throw error;
    await enterDashboard(data.session);
  } catch (error) {
    console.error("Administrator sign-in failed:", error);
    setNotice(authNotice, error.message || "Não foi possível entrar.", "error");
  } finally {
    button.disabled = false;
  }
});

$("#reset-password").addEventListener("click", async () => {
  const email = String($("#login-email").value).trim();
  if (!email) {
    setNotice(authNotice, "Informe seu e-mail para receber o link de redefinição.", "error");
    $("#login-email").focus();
    return;
  }
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: new URL("./admin.html", window.location.href).href,
    });
    if (error) throw error;
    setNotice(authNotice, "Se o e-mail estiver cadastrado, você receberá as instruções de redefinição.", "success");
  } catch (error) {
    console.error("Password reset request failed:", error);
    setNotice(authNotice, error.message || "Não foi possível solicitar a redefinição.", "error");
  }
});

passwordUpdateForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const password = String(new FormData(passwordUpdateForm).get("password"));
  try {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
    recoveryMode = false;
    passwordUpdateForm.reset();
    const { data, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;
    if (!data.session) {
      showLogin("Senha atualizada. Entre com a nova senha.", "success");
      return;
    }
    await enterDashboard(data.session);
  } catch (error) {
    console.error("Password update failed:", error);
    setNotice(authNotice, error.message || "Não foi possível atualizar a senha.", "error");
  }
});

$("#sign-out").addEventListener("click", async () => {
  const { error } = await supabase.auth.signOut();
  if (error) {
    console.error("Administrator sign-out failed:", error);
    showAdminMessage(`Não foi possível sair: ${error.message}`, "error");
  } else {
    showLogin("Você saiu do painel.", "success");
  }
});

supabase.auth.onAuthStateChange((event) => {
  if (event === "PASSWORD_RECOVERY") showPasswordRecovery();
  if (event === "SIGNED_OUT") showLogin();
});

async function countRows(table) {
  const { count, error } = await supabase.from(table).select("id", { count: "exact", head: true });
  if (error) throw error;
  return count ?? 0;
}

async function loadOverview() {
  showAdminMessage("");
  const metrics = [
    ["visits", "page_views"],
    ["clients", "client_leads"],
    ["quotes", "quote_requests"],
    ["products", "site_products"],
  ];

  try {
    const counts = await Promise.all(metrics.map(([, table]) => countRows(table)));
    metrics.forEach(([key], index) => {
      $(`[data-metric="${key}"]`).textContent = counts[index].toLocaleString("pt-BR");
    });
  } catch (error) {
    console.error("Could not load dashboard metrics:", error);
    showAdminMessage(`Não foi possível carregar as métricas: ${error.message}`, "error");
  }

  try {
    const [clients, quotes] = await Promise.all([
      supabase.from("client_leads").select("id,name,phone,status,created_at").order("created_at", { ascending: false }).limit(5),
      supabase.from("quote_requests").select("id,name,phone,status,created_at").order("created_at", { ascending: false }).limit(5),
    ]);
    if (clients.error) throw clients.error;
    if (quotes.error) throw quotes.error;
    const requests = [
      ...(clients.data || []).map((row) => ({ ...row, type: "Cliente" })),
      ...(quotes.data || []).map((row) => ({ ...row, type: "Orçamento" })),
    ].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 8);
    $("#recent-requests").innerHTML = requests.length
      ? requests.map((row) => `<tr><td>${row.type}</td><td>${escapeHtml(row.name)}</td><td>${escapeHtml(row.phone)}</td><td>${formatDate(row.created_at)}</td><td>${statusLabel(row.status)}</td></tr>`).join("")
      : '<tr><td class="empty-row" colspan="5">Ainda não há pedidos registrados.</td></tr>';
  } catch (error) {
    console.error("Could not load recent requests:", error);
    showAdminMessage(`Não foi possível carregar os pedidos recentes: ${error.message}`, "error");
  }
}

function statusControl(table, row) {
  const statuses = ["new", "contacted", "completed"];
  return `<select data-status-table="${table}" data-id="${escapeHtml(row.id)}" aria-label="Status de ${escapeHtml(row.name)}">
    ${statuses.map((status) => `<option value="${status}"${row.status === status ? " selected" : ""}>${statusLabel(status)}</option>`).join("")}
  </select>`;
}

function actionButtons(table, id) {
  return `<div class="row-actions"><button class="row-button danger" type="button" data-delete-table="${table}" data-id="${escapeHtml(id)}">Excluir</button></div>`;
}

async function loadClients() {
  const { data, error } = await supabase.from("client_leads").select("*").order("created_at", { ascending: false });
  if (error) {
    console.error("Could not load client registrations:", error);
    showAdminMessage(`Não foi possível carregar os cadastros: ${error.message}`, "error");
    return;
  }
  $("#client-leads").innerHTML = data.length
    ? data.map((row) => `<tr>
        <td>${escapeHtml(row.name)}</td><td>${escapeHtml(row.phone)}</td><td>${escapeHtml(row.device || "—")}</td>
        <td>${formatDate(row.created_at)}</td><td>${statusControl("client_leads", row)}</td><td>${actionButtons("client_leads", row.id)}</td>
      </tr>`).join("")
    : '<tr><td class="empty-row" colspan="6">Nenhum cadastro recebido.</td></tr>';
}

async function loadQuotes() {
  const { data, error } = await supabase.from("quote_requests").select("*").order("created_at", { ascending: false });
  if (error) {
    console.error("Could not load quote requests:", error);
    showAdminMessage(`Não foi possível carregar os orçamentos: ${error.message}`, "error");
    return;
  }
  $("#quote-requests").innerHTML = data.length
    ? data.map((row) => `<tr>
        <td>${escapeHtml(row.name)}<small>${escapeHtml(row.phone)}</small></td>
        <td>${escapeHtml(row.neighborhood || "—")}</td>
        <td>${escapeHtml(row.device || "—")}<small>${escapeHtml(row.problem || "")}</small></td>
        <td>${formatDate(row.created_at)}</td><td>${statusControl("quote_requests", row)}</td>
        <td>${actionButtons("quote_requests", row.id)}</td>
      </tr>`).join("")
    : '<tr><td class="empty-row" colspan="6">Nenhum pedido de orçamento recebido.</td></tr>';
}

function slugify(value) {
  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

productForm.elements.name.addEventListener("input", () => {
  if (!productForm.elements.id.value) productForm.elements.slug.value = slugify(productForm.elements.name.value);
});

productForm.addEventListener("reset", () => {
  window.setTimeout(() => { $("#product-form-title").textContent = "Novo produto"; }, 0);
});

async function loadProducts() {
  const { data, error } = await supabase.from("site_products").select("*").order("sort_order", { ascending: true });
  if (error) {
    console.error("Could not load products:", error);
    showAdminMessage(`Não foi possível carregar os produtos: ${error.message}`, "error");
    return;
  }
  $("#product-list").innerHTML = data.length
    ? data.map((row) => `<tr>
        <td>${escapeHtml(row.name)}<small>${escapeHtml(row.label)}</small></td>
        <td>${row.kind === "phone" ? "Aparelho" : "Acessório"}</td>
        <td>${escapeHtml(row.price || "—")}</td>
        <td>${row.active ? "Sim" : "Não"}</td>
        <td><div class="row-actions"><button class="row-button" type="button" data-edit-product="${escapeHtml(row.id)}">Editar</button>${actionButtons("site_products", row.id).replace('<div class="row-actions">', "").replace("</div>", "")}</div></td>
      </tr>`).join("")
    : '<tr><td class="empty-row" colspan="5">Nenhum produto cadastrado.</td></tr>';

  $("#product-list").onclick = (event) => {
    const editButton = event.target.closest("[data-edit-product]");
    if (editButton) {
      const product = data.find((item) => item.id === editButton.dataset.editProduct);
      if (product) {
        Object.entries(product).forEach(([key, value]) => {
          const field = productForm.elements.namedItem(key);
          if (!field) return;
          if (field.type === "checkbox") field.checked = Boolean(value);
          else if (field.type !== "file") field.value = value ?? "";
        });
        $("#product-form-title").textContent = "Editar produto";
        productForm.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  };
}

productForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(productForm);
  const id = String(form.get("id") || "");
  const payload = {
    slug: slugify(form.get("slug")),
    kind: form.get("kind"),
    name: String(form.get("name")).trim(),
    label: String(form.get("label") || "").trim(),
    badge: String(form.get("badge") || "").trim(),
    description: String(form.get("description") || "").trim(),
    price: String(form.get("price") || "").trim(),
    image_url: String(form.get("image_url") || "").trim(),
    whatsapp_message: String(form.get("whatsapp_message") || "").trim(),
    sort_order: Number(form.get("sort_order")) || 0,
    active: productForm.elements.active.checked,
    updated_at: new Date().toISOString(),
  };
  try {
    const result = id
      ? await supabase.from("site_products").update(payload).eq("id", id)
      : await supabase.from("site_products").insert(payload);
    if (result.error) throw result.error;
    productForm.reset();
    productForm.elements.id.value = "";
    showAdminMessage("Produto salvo.", "success");
    await loadProducts();
  } catch (error) {
    console.error("Could not save product:", error);
    showAdminMessage(`Não foi possível salvar o produto: ${error.message}`, "error");
  }
});

productForm.addEventListener("change", async (event) => {
  if (event.target.id !== "product-image" || !event.target.files?.[0]) return;
  try {
    const url = await uploadImage(event.target.files[0]);
    productForm.elements.image_url.value = url;
    showAdminMessage("Imagem enviada. Salve o produto para aplicá-la no site.", "success");
  } catch (error) {
    console.error("Could not upload product image:", error);
    showAdminMessage(`Não foi possível enviar a imagem: ${error.message}`, "error");
  } finally {
    event.target.value = "";
  }
});

serviceForm.elements.name.addEventListener("input", () => {
  if (!serviceForm.elements.id.value) serviceForm.elements.slug.value = slugify(serviceForm.elements.name.value);
});
serviceForm.addEventListener("reset", () => {
  window.setTimeout(() => { $("#service-form-title").textContent = "Novo serviço"; }, 0);
});

async function loadServices() {
  const { data, error } = await supabase.from("site_services").select("*").order("sort_order", { ascending: true });
  if (error) {
    console.error("Could not load services:", error);
    showAdminMessage(`Não foi possível carregar os serviços: ${error.message}`, "error");
    return;
  }
  $("#service-list").innerHTML = data.length
    ? data.map((row) => `<tr>
        <td>${escapeHtml(row.name)}<small>${escapeHtml(row.description)}</small></td>
        <td>${escapeHtml(row.price || "—")}</td><td>${row.active ? "Sim" : "Não"}</td>
        <td><div class="row-actions"><button class="row-button" type="button" data-edit-service="${escapeHtml(row.id)}">Editar</button>${actionButtons("site_services", row.id).replace('<div class="row-actions">', "").replace("</div>", "")}</div></td>
      </tr>`).join("")
    : '<tr><td class="empty-row" colspan="4">Nenhum serviço cadastrado.</td></tr>';

  $("#service-list").onclick = (event) => {
    const editButton = event.target.closest("[data-edit-service]");
    if (editButton) {
      const service = data.find((item) => item.id === editButton.dataset.editService);
      if (service) {
        Object.entries(service).forEach(([key, value]) => {
          const field = serviceForm.elements.namedItem(key);
          if (!field) return;
          if (field.type === "checkbox") field.checked = Boolean(value);
          else field.value = value ?? "";
        });
        $("#service-form-title").textContent = "Editar serviço";
        serviceForm.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  };
}

serviceForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(serviceForm);
  const id = String(form.get("id") || "");
  const payload = {
    slug: slugify(form.get("slug")),
    name: String(form.get("name")).trim(),
    description: String(form.get("description") || "").trim(),
    price: String(form.get("price") || "").trim(),
    sort_order: Number(form.get("sort_order")) || 0,
    active: serviceForm.elements.active.checked,
    updated_at: new Date().toISOString(),
  };
  try {
    const result = id
      ? await supabase.from("site_services").update(payload).eq("id", id)
      : await supabase.from("site_services").insert(payload);
    if (result.error) throw result.error;
    serviceForm.reset();
    serviceForm.elements.id.value = "";
    showAdminMessage("Serviço salvo.", "success");
    await loadServices();
  } catch (error) {
    console.error("Could not save service:", error);
    showAdminMessage(`Não foi possível salvar o serviço: ${error.message}`, "error");
  }
});

async function loadContent() {
  const { data, error } = await supabase.from("site_content").select("*").order("key", { ascending: true });
  if (error) {
    console.error("Could not load website content:", error);
    showAdminMessage(`Não foi possível carregar o conteúdo: ${error.message}`, "error");
    return;
  }
  $("#content-list").innerHTML = data.length
    ? data.map((row) => `<tr data-content-row="${escapeHtml(row.key)}">
        <td class="content-key">${escapeHtml(row.key)}</td>
        <td><textarea class="content-value" data-content-value rows="3">${escapeHtml(row.value)}</textarea></td>
        <td><div class="row-actions"><button class="row-button" type="button" data-save-content>Salvar</button><button class="row-button danger" type="button" data-delete-content>Excluir</button></div></td>
      </tr>`).join("")
    : '<tr><td class="empty-row" colspan="3">Nenhum texto cadastrado.</td></tr>';
}

$("#content-list").addEventListener("click", async (event) => {
  const row = event.target.closest("[data-content-row]");
  if (!row) return;
  const key = row.dataset.contentRow;
  try {
    if (event.target.closest("[data-save-content]")) {
      const value = $("[data-content-value]", row).value;
      const { error } = await supabase.from("site_content").upsert({ key, value, updated_at: new Date().toISOString() });
      if (error) throw error;
      showAdminMessage(`Texto "${key}" salvo.`, "success");
    } else if (event.target.closest("[data-delete-content]")) {
      if (!window.confirm(`Excluir o texto "${key}" do site?`)) return;
      const { error } = await supabase.from("site_content").delete().eq("key", key);
      if (error) throw error;
      await loadContent();
      showAdminMessage(`Texto "${key}" excluído.`, "success");
    }
  } catch (error) {
    console.error("Could not update website content:", error);
    showAdminMessage(`Não foi possível atualizar o texto: ${error.message}`, "error");
  }
});

$("#content-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const values = new FormData(event.currentTarget);
  const key = slugify(values.get("key")).replace(/-/g, "_");
  try {
    const { error } = await supabase.from("site_content").upsert({
      key,
      value: String(values.get("value")).trim(),
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;
    event.currentTarget.reset();
    await loadContent();
    showAdminMessage(`Texto "${key}" adicionado.`, "success");
  } catch (error) {
    console.error("Could not add website content:", error);
    showAdminMessage(`Não foi possível adicionar o texto: ${error.message}`, "error");
  }
});

const allowedImageTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
async function uploadImage(file) {
  if (!allowedImageTypes.has(file.type)) throw new Error("Use uma imagem JPG, PNG, WebP ou GIF.");
  if (file.size > 5 * 1024 * 1024) throw new Error("A imagem ultrapassa o limite de 5 MB.");
  const extension = ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" })[file.type];
  const imageId = typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const path = `${imageId}.${extension}`;
  const { error } = await supabase.storage.from("site-media").upload(path, file, {
    cacheControl: "3600",
    contentType: file.type,
    upsert: false,
  });
  if (error) throw error;
  const { data } = supabase.storage.from("site-media").getPublicUrl(path);
  return data.publicUrl;
}

async function loadMedia() {
  const container = $("#media-list");
  const { data, error } = await supabase.storage.from("site-media").list("", {
    limit: 100,
    sortBy: { column: "created_at", order: "desc" },
  });
  if (error) {
    console.error("Could not load the media library:", error);
    showAdminMessage(`Não foi possível carregar as imagens: ${error.message}`, "error");
    return;
  }
  const files = (data || []).filter((file) => file.name && file.id);
  container.innerHTML = files.length
    ? files.map((file) => {
      const { data: publicUrl } = supabase.storage.from("site-media").getPublicUrl(file.name);
      return `<article class="media-card" data-media-path="${escapeHtml(file.name)}">
        <img src="${escapeHtml(publicUrl.publicUrl)}" alt="${escapeHtml(file.name)}" loading="lazy" />
        <div><p>${escapeHtml(file.name)}</p><div class="row-actions">
          <button class="row-button" type="button" data-copy-media="${escapeHtml(publicUrl.publicUrl)}">Copiar URL</button>
          <button class="row-button danger" type="button" data-delete-media>Excluir</button>
        </div></div>
      </article>`;
    }).join("")
    : '<p class="muted">Ainda não há imagens enviadas.</p>';
}

$("#media-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const file = $("#media-file").files[0];
  if (!file) return;
  try {
    const url = await uploadImage(file);
    $("#media-form").reset();
    await loadMedia();
    showAdminMessage(`Imagem enviada. URL: ${url}`, "success");
  } catch (error) {
    console.error("Could not upload media:", error);
    showAdminMessage(`Não foi possível enviar a imagem: ${error.message}`, "error");
  }
});

$("#media-list").addEventListener("click", async (event) => {
  const copyButton = event.target.closest("[data-copy-media]");
  const deleteButton = event.target.closest("[data-delete-media]");
  if (copyButton) {
    try {
      await navigator.clipboard.writeText(copyButton.dataset.copyMedia);
      showAdminMessage("URL da imagem copiada.", "success");
    } catch (error) {
      console.error("Could not copy image URL:", error);
      showAdminMessage("Não foi possível copiar a URL. Abra a imagem e copie o endereço manualmente.", "error");
    }
    return;
  }
  if (!deleteButton) return;
  const path = deleteButton.closest("[data-media-path]").dataset.mediaPath;
  if (!window.confirm(`Excluir a imagem "${path}"?`)) return;
  try {
    const { error } = await supabase.storage.from("site-media").remove([path]);
    if (error) throw error;
    await loadMedia();
    showAdminMessage("Imagem excluída.", "success");
  } catch (error) {
    console.error("Could not delete media:", error);
    showAdminMessage(`Não foi possível excluir a imagem: ${error.message}`, "error");
  }
});

document.body.addEventListener("change", async (event) => {
  const control = event.target.closest("[data-status-table]");
  if (!control) return;
  const table = control.dataset.statusTable;
  if (!["client_leads", "quote_requests"].includes(table)) return;
  try {
    const { error } = await supabase.from(table).update({ status: control.value }).eq("id", control.dataset.id);
    if (error) throw error;
    showAdminMessage("Status atualizado.", "success");
  } catch (error) {
    console.error("Could not update request status:", error);
    showAdminMessage(`Não foi possível atualizar o status: ${error.message}`, "error");
  }
});

document.body.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-delete-table]");
  if (!button) return;
  const table = button.dataset.deleteTable;
  const allowedTables = ["client_leads", "quote_requests", "site_products", "site_services"];
  if (!allowedTables.includes(table) || !window.confirm("Excluir este registro permanentemente?")) return;
  try {
    const { error } = await supabase.from(table).delete().eq("id", button.dataset.id);
    if (error) throw error;
    showAdminMessage("Registro excluído.", "success");
    if (table === "client_leads") await loadClients();
    else if (table === "quote_requests") await loadQuotes();
    else if (table === "site_products") await loadProducts();
    else await loadServices();
  } catch (error) {
    console.error("Could not delete record:", error);
    showAdminMessage(`Não foi possível excluir o registro: ${error.message}`, "error");
  }
});

async function showView(name) {
  const labels = {
    overview: "Visão geral",
    clients: "Clientes",
    quotes: "Orçamentos",
    products: "Produtos e aparelhos",
    services: "Serviços",
    content: "Conteúdo do site",
    media: "Imagens",
  };
  $$("[data-panel]").forEach((panel) => { panel.hidden = panel.dataset.panel !== name; });
  $$("[data-view]").forEach((button) => { button.classList.toggle("active", button.dataset.view === name); });
  $("#page-title").textContent = labels[name];
  showAdminMessage("");
  try {
    if (name === "overview") await loadOverview();
    else if (name === "clients") await loadClients();
    else if (name === "quotes") await loadQuotes();
    else if (name === "products") await loadProducts();
    else if (name === "services") await loadServices();
    else if (name === "content") await loadContent();
    else if (name === "media") await loadMedia();
  } catch (error) {
    console.error("Could not load the requested dashboard section:", error);
    showAdminMessage(`Não foi possível carregar esta seção: ${error.message}`, "error");
  }
}

$$("[data-view]").forEach((button) => {
  button.addEventListener("click", () => { void showView(button.dataset.view); });
});

async function initialize() {
  try {
    if (recoveryMode) {
      showPasswordRecovery();
      return;
    }
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (data.session) await enterDashboard(data.session);
  } catch (error) {
    console.error("Could not initialize the administrator session:", error);
    showLogin(`Não foi possível verificar a sessão: ${error.message}`, "error");
  }
}

void initialize();
