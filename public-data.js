function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function safeImageUrl(value) {
  if (!value) return "";
  try {
    const url = new URL(value, window.location.href);
    return ["https:", "http:", "file:"].includes(url.protocol) ? url.href : "";
  } catch (error) {
    console.error("Invalid image URL from site content:", error);
    return "";
  }
}

function whatsappUrl(message) {
  const text = encodeURIComponent(message || "Olá! Quero informações sobre um produto.");
  return `https://wa.me/message/YRGBGXL42F5NF1?text=${text}`;
}

function renderProduct(product, index) {
  const image = safeImageUrl(product.image_url);
  const name = escapeHtml(product.name);
  const description = escapeHtml(product.description);
  const label = escapeHtml(product.label);
  const badge = escapeHtml(product.badge);
  const price = product.price ? `<p class="managed-price">${escapeHtml(product.price)}</p>` : "";

  if (product.kind === "phone") {
    return `
      <article class="phone-card${index === 0 ? " phone-card-featured" : ""}">
        <div class="phone-badge">${badge || "Consulte"}</div>
        <div class="phone-art">${image ? `<img src="${escapeHtml(image)}" alt="${name}" />` : ""}</div>
        <div class="phone-info">
          <p class="phone-type">${label}</p>
          <h3>${name}</h3>
          <p>${description}</p>
          ${price}
          <a class="phone-cta" href="${whatsappUrl(product.whatsapp_message)}" target="_blank" rel="noreferrer">Consultar no WhatsApp <span>→</span></a>
        </div>
      </article>`;
  }

  return `
    <article>
      <div class="product-art">
        ${image ? `<img class="managed-product-image" src="${escapeHtml(image)}" alt="${name}" loading="lazy" />` : `<span>${label || "PRODUTO"}</span>`}
      </div>
      <h3>${name}</h3>
      <p>${description}</p>
      ${price}
    </article>`;
}

function renderServices(services) {
  const container = document.querySelector(".cards.services");
  if (!container) return;
  const icon = container.querySelector(".service-mascot")?.outerHTML || "";

  container.innerHTML = services.map((service, index) => `
    <article>
      <div class="service-card-top">
        <span class="card-number">${String(index + 1).padStart(2, "0")}</span>
        ${icon}
      </div>
      <h3>${escapeHtml(service.name)}</h3>
      <p>${escapeHtml(service.description)}</p>
      ${service.price ? `<p class="managed-price">${escapeHtml(service.price)}</p>` : ""}
    </article>`).join("");
}

async function loadPublicData(supabase) {
  try {
    const { data: content, error: contentError } = await supabase
      .from("site_content")
      .select("key,value");
    if (contentError) throw contentError;
    for (const item of content || []) {
      document.querySelectorAll("[data-content]").forEach((target) => {
        if (target.dataset.content === item.key) target.textContent = item.value;
      });
    }

    const { data: products, error: productsError } = await supabase
      .from("site_products")
      .select("kind,name,label,badge,description,price,image_url,whatsapp_message,sort_order")
      .eq("active", true)
      .order("sort_order", { ascending: true });
    if (productsError) throw productsError;
    if (products) {
      const accessories = products.filter((product) => product.kind === "accessory");
      const phones = products.filter((product) => product.kind === "phone");
      const accessoryGrid = document.querySelector(".cards.products");
      const phoneGrid = document.querySelector(".phone-grid");
      if (accessoryGrid) accessoryGrid.innerHTML = accessories.map(renderProduct).join("");
      if (phoneGrid) phoneGrid.innerHTML = phones.map(renderProduct).join("");
    }

    const { data: services, error: servicesError } = await supabase
      .from("site_services")
      .select("name,description,price,sort_order")
      .eq("active", true)
      .order("sort_order", { ascending: true });
    if (servicesError) throw servicesError;
    if (services) renderServices(services);
  } catch (error) {
    console.error("Could not load editable website content; static content remains visible:", error);
  }
}

window.DuduBackendReady = import("./supabase-client.js")
  .then(({ supabase }) => {
    const backend = {
      async saveClientRegistration(data) {
        const { error } = await supabase.from("client_leads").insert({
          name: data.name,
          phone: data.phone,
          device: data.device,
        });
        if (error) throw error;
      },
      async saveQuoteRequest(data) {
        const { error } = await supabase.from("quote_requests").insert({
          name: data.name,
          phone: data.phone,
          neighborhood: data.neighborhood,
          device: data.device,
          problem: data.problem,
          attachment_names: data.attachmentNames,
        });
        if (error) throw error;
      },
    };

    void supabase.from("page_views").insert({ path: window.location.pathname })
      .then(({ error }) => {
        if (error) console.error("Could not record this page view:", error);
      })
      .catch((error) => {
        console.error("Could not record this page view:", error);
      });
    void loadPublicData(supabase);
    return backend;
  })
  .catch((error) => {
    console.error("The online dashboard is not available on this visit:", error);
    return null;
  });
