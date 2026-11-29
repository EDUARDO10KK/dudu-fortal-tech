const savedTheme = localStorage.getItem("dudu-theme") || "dark";
document.body.dataset.theme = savedTheme;

const clientGate = document.getElementById("client-gate");
const clientRegistration = document.getElementById("client-registration");
const clientCancel = document.getElementById("client-cancel");
const clientGateStatus = document.getElementById("client-gate-status");
const clientWhatsappButton = document.getElementById("client-whatsapp");
let clientWhatsappUrl = "";

clientGate.showModal();

clientCancel.addEventListener("click", () => clientGate.close());

async function playClientCelebration() {
  const AudioContext = window.AudioContext;
  if (!AudioContext) throw new Error("Web Audio is not supported");

  const audioContext = new AudioContext();
  try {
    await audioContext.resume();
    const melody = [
      { frequency: 659.25, at: 0, duration: .18 },
      { frequency: 783.99, at: .2, duration: .18 },
      { frequency: 987.77, at: .4, duration: .2 },
      { frequency: 1318.51, at: .63, duration: .42 },
      { frequency: 1046.5, at: 1.1, duration: .18 },
      { frequency: 1318.51, at: 1.32, duration: .42 },
    ];

    melody.forEach(({ frequency, at, duration }) => {
      const oscillator = audioContext.createOscillator();
      const volume = audioContext.createGain();
      const start = audioContext.currentTime + at;
      oscillator.type = "triangle";
      oscillator.frequency.setValueAtTime(frequency, start);
      volume.gain.setValueAtTime(.0001, start);
      volume.gain.linearRampToValueAtTime(.11, start + .025);
      volume.gain.exponentialRampToValueAtTime(.0001, start + duration);
      oscillator.connect(volume);
      volume.connect(audioContext.destination);
      oscillator.start(start);
      oscillator.stop(start + duration + .02);
    });

    await new Promise((resolve) => window.setTimeout(resolve, 1800));
  } finally {
    if (audioContext.state !== "closed") await audioContext.close();
  }
}

clientRegistration.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(clientRegistration);
  const message = [
    "Olá! Quero me cadastrar como cliente da Dudu Fortal Tech.",
    `Nome: ${data.get("nome")}`,
    `Telefone/WhatsApp: ${data.get("telefone")}`,
    `Modelo do celular: ${data.get("aparelho")}`,
  ].join("\n");
  clientWhatsappUrl = `https://wa.me/message/YRGBGXL42F5NF1?text=${encodeURIComponent(message)}`;
  clientRegistration.hidden = true;
  clientGateStatus.textContent = "Registrando seus dados...";
  let registrationSaved = false;
  try {
    const backend = await (window.DuduBackendReady || Promise.resolve(null));
    if (!backend) throw new Error("O serviço de cadastro não está disponível.");
    await backend.saveClientRegistration({
      name: data.get("nome"),
      phone: data.get("telefone"),
      device: data.get("aparelho"),
    });
    registrationSaved = true;
  } catch (error) {
    console.error("Could not save client registration:", error);
  }

  clientWhatsappButton.hidden = false;
  clientWhatsappButton.disabled = true;
  clientWhatsappButton.textContent = "Preparando sua comemoração...";
  clientGateStatus.textContent = "🎉 Parabéns! Seu pedido de cadastro está pronto. Vamos comemorar!";

  let celebrationMessage = "";
  try {
    await playClientCelebration();
    celebrationMessage = "🎉 Que bom ter você com a gente! Toque abaixo para enviar seus dados pelo WhatsApp e concluir o cadastro.";
  } catch (error) {
    console.error("Could not play the client celebration sound:", error);
    celebrationMessage = "Seu pedido está pronto. O navegador não permitiu tocar a música, mas você pode continuar para o WhatsApp.";
  }

  const registrationStatus = registrationSaved
    ? "Seus dados também ficaram registrados no painel."
    : "Não conseguimos registrar seus dados no painel; você ainda pode concluir pelo WhatsApp.";
  clientGateStatus.textContent = `${celebrationMessage} ${registrationStatus}`;
  clientWhatsappButton.disabled = false;
  clientWhatsappButton.textContent = "Enviar cadastro pelo WhatsApp";
  clientWhatsappButton.focus();
});

clientWhatsappButton.addEventListener("click", () => {
  if (!clientWhatsappUrl) return;
  const whatsappTab = window.open(clientWhatsappUrl, "_blank");
  if (!whatsappTab) {
    clientGateStatus.textContent = "O navegador bloqueou a nova aba. Permita pop-ups para abrir o WhatsApp ou cancele para visitar o site.";
    return;
  }
  whatsappTab.opener = null;
  clientGate.close();
});

const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
if ("IntersectionObserver" in window && !prefersReducedMotion) {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-visible");
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.14, rootMargin: "0px 0px -36px 0px" });

  document.querySelectorAll(
    ".section-heading, .cards article, .phone-card, .contact-section > div, .contact-form"
  ).forEach((element) => {
    element.classList.add("reveal-on-scroll");
    revealObserver.observe(element);
  });
}

document.querySelector(".theme-toggle").addEventListener("click", () => {
  const theme = document.body.dataset.theme === "dark" ? "light" : "dark";
  document.body.dataset.theme = theme;
  localStorage.setItem("dudu-theme", theme);
});

const contactForm = document.getElementById("contact-form");
const mediaInput = document.getElementById("media-files");
const mediaSelection = document.getElementById("media-selection");
const formStatus = document.getElementById("form-status");

mediaInput.addEventListener("change", () => {
  const files = [...mediaInput.files];
  mediaSelection.textContent = files.length
    ? `Arquivos selecionados: ${files.map((file) => file.name).join(", ")}`
    : "";
  formStatus.textContent = "";
});

contactForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(contactForm);
  const files = [...mediaInput.files];
  let quoteSaved = false;
  try {
    const backend = await (window.DuduBackendReady || Promise.resolve(null));
    if (!backend) throw new Error("O serviço de orçamento não está disponível.");
    await backend.saveQuoteRequest({
      name: data.get("nome"),
      phone: data.get("telefone"),
      neighborhood: data.get("bairro"),
      device: data.get("aparelho"),
      problem: data.get("problema"),
      attachmentNames: files.map((file) => file.name),
    });
    quoteSaved = true;
  } catch (error) {
    console.error("Could not save quote request:", error);
  }
  const quoteSaveStatus = quoteSaved
    ? "O pedido ficou registrado no painel."
    : "Não conseguimos registrar o pedido no painel; você ainda pode falar pelo WhatsApp.";
  const message = [
    "Olá! Gostaria de solicitar um orçamento.",
    `Nome: ${data.get("nome")}`,
    `Telefone: ${data.get("telefone")}`,
    `Bairro: ${data.get("bairro")}`,
    `Aparelho: ${data.get("aparelho")}`,
    `Problema: ${data.get("problema")}`,
    ...(files.length ? [
      `Arquivos escolhidos: ${files.map((file) => file.name).join(", ")}`,
      "Vou anexar as fotos ou vídeos do problema nesta conversa.",
    ] : []),
  ].join("\n");

  if (files.length && navigator.canShare?.({ files }) && navigator.share) {
    try {
      await navigator.share({
        title: "Orçamento - Dudu Fortal Tech",
        text: message,
        files,
      });
      formStatus.textContent = `Compartilhamento aberto. Selecione o WhatsApp para enviar os arquivos. ${quoteSaveStatus}`;
      return;
    } catch (error) {
      if (error.name === "AbortError") {
        formStatus.textContent = `Compartilhamento cancelado. ${quoteSaveStatus}`;
        return;
      }
      formStatus.textContent = `Não foi possível compartilhar os arquivos automaticamente. Anexe-os no WhatsApp. ${quoteSaveStatus}`;
    }
  } else if (files.length) {
    formStatus.textContent = `O WhatsApp será aberto. Anexe nele os arquivos selecionados para enviar as fotos ou vídeos. ${quoteSaveStatus}`;
  }

  window.location.href = `https://wa.me/message/YRGBGXL42F5NF1?text=${encodeURIComponent(message)}`;
});

const chatLauncher = document.getElementById("chat-launcher");
const chatWindow = document.getElementById("site-chat");
const chatClose = document.getElementById("chat-close");
const chatForm = document.getElementById("site-chat-form");
const chatMessage = document.getElementById("chat-message");
const chatStatus = document.getElementById("chat-status");

function closeChat() {
  chatWindow.hidden = true;
  chatLauncher.setAttribute("aria-expanded", "false");
  chatLauncher.focus();
}

chatLauncher.addEventListener("click", () => {
  chatWindow.hidden = !chatWindow.hidden;
  chatLauncher.setAttribute("aria-expanded", String(!chatWindow.hidden));
  if (!chatWindow.hidden) chatMessage.focus();
});

chatClose.addEventListener("click", closeChat);

chatWindow.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeChat();
});

chatForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const message = chatMessage.value.trim();
  if (!message) return;

  const whatsappUrl = `https://wa.me/message/YRGBGXL42F5NF1?text=${encodeURIComponent(message)}`;
  const whatsappTab = window.open(whatsappUrl, "_blank");
  if (whatsappTab) {
    whatsappTab.opener = null;
    chatStatus.textContent = "WhatsApp aberto em outra aba para continuar a conversa.";
    chatMessage.value = "";
  } else {
    chatStatus.textContent = "O navegador bloqueou a nova aba. Permita pop-ups para abrir o WhatsApp.";
  }
});
