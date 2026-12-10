const API_URL =
  "https://script.google.com/macros/s/AKfycbzf7FlpKzXahImN9ENMq8AuUiJaqRWIQkHosohOmy1JzaAdbq6LdeauUtqa-YdkKxJL/exec";

let produtos = [];
let pinAtual = sessionStorage.getItem("dinanas_pin") || "";

const chatEl = document.getElementById("chat");
const formEl = document.getElementById("form-chat");
const inputEl = document.getElementById("msg-input");
const statusEl = document.getElementById("status-texto");
const pinOverlay = document.getElementById("pin-overlay");
const pinInput = document.getElementById("pin-input");
const pinBtn = document.getElementById("pin-btn");
const pinErro = document.getElementById("pin-erro");

// === INICIALIZAÇÃO ===
if (pinAtual) {
  pinOverlay.classList.add("oculto");
  iniciarApp();
}

pinBtn.addEventListener("click", entrarComPin);
pinInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") entrarComPin();
});

function entrarComPin() {
  const valor = pinInput.value.trim();
  if (valor.length < 4) {
    pinErro.textContent = "Digite pelo menos 4 dígitos.";
    return;
  }
  pinAtual = valor;
  sessionStorage.setItem("dinanas_pin", pinAtual);
  pinOverlay.classList.add("oculto");
  iniciarApp();
}

function iniciarApp() {
  carregarProdutos(true);
}

document.getElementById("btn-atualizar").addEventListener("click", () => {
  carregarProdutos(false);
});

document.querySelectorAll(".atalhos button").forEach((btn) => {
  btn.addEventListener("click", () => {
    const cmd = btn.getAttribute("data-cmd");
    adicionarMensagem(cmd, "user");
    processarMensagem(cmd);
  });
});

formEl.addEventListener("submit", (e) => {
  e.preventDefault();
  const texto = inputEl.value.trim();
  if (!texto) return;
  inputEl.value = "";
  adicionarMensagem(texto, "user");
  processarMensagem(texto);
});

// === COMUNICAÇÃO COM GOOGLE SHEETS ===
async function carregarProdutos(primeiraVez) {
  statusEl.textContent = "Sincronizando planilha...";
  try {
    const res = await fetch(API_URL);
    const data = await res.json();
    if (!data.ok) throw new Error(data.erro || "Erro ao ler planilha");

    produtos = data.produtos || [];
    statusEl.textContent = `${produtos.length} produtos conectados`;

    if (primeiraVez) {
      adicionarMensagem(
        `Olá, Ana! ✨ Estou conectado à sua planilha (${produtos.length} itens).\n\nVocê pode digitar coisas como:\n• "vendi 2 lip oil"\n• "entrou 5 base melana"\n• "quanto tem de bruma?"\n• "mudar preço pó banana para 12"\n• "acabando"`,
        "bot"
      );
    } else {
      adicionarMensagem(`Planilha atualizada! (${produtos.length} produtos carregados)`, "bot");
    }
  } catch (err) {
    statusEl.textContent = "Erro de conexão";
    adicionarMensagem(`Não consegui carregar a planilha: ${err.message}`, "bot");
  }
}

async function enviarAcao(payload) {
  try {
    const res = await fetch(API_URL, {
      method: "POST",
      body: JSON.stringify({ ...payload, pin: pinAtual }),
    });
    const data = await res.json();

    if (!data.ok && data.erro && data.erro.toLowerCase().includes("pin")) {
      sessionStorage.removeItem("dinanas_pin");
      pinAtual = "";
      pinErro.textContent = "PIN incorreto. Tente novamente.";
      pinOverlay.classList.remove("oculto");
      return null;
    }

    return data;
  } catch (err) {
    return { ok: false, erro: "Falha de rede ao salvar na planilha." };
  }
}

// === UTILITÁRIOS DE BUSCA ===
function normalizar(str) {
  return String(str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function formatarMoeda(valor) {
  return Number(valor || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function buscarProdutos(termo) {
  const stopWords = new Set(["de", "da", "do", "das", "dos", "para", "com", "em", "e", "a", "o"]);
  const palavras = normalizar(termo)
    .split(/\s+/)
    .filter((p) => p.length > 1 && !stopWords.has(p));

  if (palavras.length === 0) return [];

  // 1. Tenta achar produtos que contenham TODAS as palavras
  let exatos = produtos.filter((p) => {
    const nome = normalizar(p.produto);
    return palavras.every((pal) => nome.includes(pal));
  });

  if (exatos.length > 0) return exatos;

  // 2. Fallback: produtos que contenham pelo menos uma palavra
  return produtos.filter((p) => {
    const nome = normalizar(p.produto);
    return palavras.some((pal) => nome.includes(pal));
  });
}

// === INTERPRETADOR DE MENSAGENS ===
function processarMensagem(textoOriginal) {
  const texto = normalizar(textoOriginal);

  if (texto === "ajuda" || texto === "help") {
    adicionarMensagem(
      `📌 Comandos que eu entendo:\n\n` +
        `1. Registrar venda (saída):\n"vendi 2 lip oil"\n"saiu 1 body splash belo charme"\n\n` +
        `2. Repor estoque (entrada):\n"entrou 10 agua micelar"\n"chegou 5 base melana"\n\n` +
        `3. Consultar item:\n"quanto tem de bruma"\n"preço perfume arabe"\n\n` +
        `4. Mudar preço:\n"mudar preço pó banana para 12"\n\n` +
        `5. Relatórios rápidos:\n"resumo", "acabando", "zerados"`,
      "bot"
    );
    return;
  }

  if (texto === "resumo") {
    const totalUnidades = produtos.reduce((acc, p) => acc + p.quantidade, 0);
    const valorEstoque = produtos.reduce((acc, p) => acc + p.quantidade * p.preco, 0);
    const baixos = produtos.filter((p) => p.quantidade > 0 && p.quantidade <= p.estoque_minimo).length;
    const zerados = produtos.filter((p) => p.quantidade === 0).length;

    adicionarMensagem(
      `📊 Resumo do Estoque:\n• Produtos cadastrados: ${produtos.length}\n• Total de unidades: ${totalUnidades}\n• Valor em estoque: ${formatarMoeda(valorEstoque)}\n• Estoque baixo: ${baixos}\n• Zerados: ${zerados}`,
      "bot"
    );
    return;
  }

  if (texto.includes("acabando") || texto.includes("baixo")) {
    const lista = produtos.filter((p) => p.quantidade > 0 && p.quantidade <= p.estoque_minimo);
    if (lista.length === 0) {
      adicionarMensagem("✅ Nenhum produto com estoque baixo no momento!", "bot");
      return;
    }
    const linhas = lista.map((p) => `• ${p.produto}: ${p.quantidade} un.`).join("\n");
    adicionarMensagem(`⚠️ Produtos acabando (≤ mínimo):\n\n${linhas}`, "bot");
    return;
  }

  if (texto.includes("zerado") || texto.includes("sem estoque") || texto.includes("esgotado")) {
    const lista = produtos.filter((p) => p.quantidade === 0);
    if (lista.length === 0) {
      adicionarMensagem("✅ Nenhum produto zerado!", "bot");
      return;
    }
    const linhas = lista.slice(0, 25).map((p) => `• ${p.produto}`).join("\n");
    const extra = lista.length > 25 ? `\n... e mais ${lista.length - 25} itens.` : "";
    adicionarMensagem(`❌ Produtos zerados (${lista.length}):\n\n${linhas}${extra}`, "bot");
    return;
  }

  // Mudar preço: "mudar preco X para 15" ou "preco X para 15"
  const matchPreco = texto.match(/(?:mudar|alterar|atualizar)?\s*preco\s+(?:de\s+|do\s+|da\s+)?(.+?)\s+(?:para|por|=)\s+(\d+(?:[.,]\d+)?)/);
  if (matchPreco) {
    const termo = matchPreco[1];
    const novoPreco = parseFloat(matchPreco[2].replace(",", "."));
    escolherProdutoEExecutar(termo, (prod) => confirmarAcao("ajuste_preco", prod, 0, novoPreco));
    return;
  }

  // Saída: "vendi 2 lip oil" | "saiu 3 base" | "-2 bruma"
  const matchSaida = texto.match(/^(?:vendi|venda|saiu|saida|tirar|baixa|-)\s*(\d+)\s+(?:de\s+|do\s+|da\s+|un\s+|unidades\s+de\s+)?(.+)/);
  if (matchSaida) {
    const qtd = parseInt(matchSaida[1], 10);
    const termo = matchSaida[2];
    escolherProdutoEExecutar(termo, (prod) => confirmarAcao("saida", prod, qtd));
    return;
  }

  // Entrada: "entrou 5 lip oil" | "chegou 10 base" | "+5 bruma"
  const matchEntrada = texto.match(/^(?:entrou|entrada|chegou|comprei|adicionar|add|repor|\+)\s*(\d+)\s+(?:de\s+|do\s+|da\s+|un\s+|unidades\s+de\s+)?(.+)/);
  if (matchEntrada) {
    const qtd = parseInt(matchEntrada[1], 10);
    const termo = matchEntrada[2];
    escolherProdutoEExecutar(termo, (prod) => confirmarAcao("entrada", prod, qtd));
    return;
  }

  // Consulta simples: remove palavras de pergunta e busca o produto
  const termoLimpo = texto
    .replace(/^(quanto tem de|quanto tem|tem|estoque de|estoque|preco de|preco|valor de|valor|ver)\s+/g, "")
    .replace(/\?/g, "")
    .trim();

  const encontrados = buscarProdutos(termoLimpo);
  if (encontrados.length === 0) {
    adicionarMensagem(
      `Não encontrei nenhum produto parecido com "${textoOriginal}".\nTente digitar só uma parte do nome (ex: "lip oil" ou "melana").`,
      "bot"
    );
    return;
  }

  const resposta = encontrados
    .slice(0, 8)
    .map((p) => `• ${p.produto}\n  Preço: ${formatarMoeda(p.preco)} | Estoque: ${p.quantidade} un.`)
    .join("\n\n");

  adicionarMensagem(`🔎 Encontrei:\n\n${resposta}`, "bot");
}

function escolherProdutoEExecutar(termo, callback) {
  const encontrados = buscarProdutos(termo);
  if (encontrados.length === 0) {
    adicionarMensagem(`Não encontrei nenhum produto com "${termo}".`, "bot");
    return;
  }

  if (encontrados.length === 1) {
    callback(encontrados[0]);
    return;
  }

  const msgEl = adicionarMensagem("Encontrei mais de um produto. Qual deles você quer?", "bot");
  const opcoesDiv = document.createElement("div");
  opcoesDiv.className = "opcoes";

  encontrados.slice(0, 6).forEach((prod) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn-opcao";
    btn.textContent = `${prod.produto} (${prod.quantidade} un. • ${formatarMoeda(prod.preco)})`;
    btn.addEventListener("click", () => {
      opcoesDiv.remove();
      callback(prod);
    });
    opcoesDiv.appendChild(btn);
  });

  msgEl.appendChild(opcoesDiv);
  rolarChat();
}

function confirmarAcao(acao, prod, qtd, novoPreco = null) {
  let textoResumo = "";
  if (acao === "saida") {
    textoResumo = `Registrar SAÍDA de ${qtd} un.?\n\n📦 ${prod.produto}\nEstoque: ${prod.quantidade} → ${prod.quantidade - qtd}`;
  } else if (acao === "entrada") {
    textoResumo = `Registrar ENTRADA de ${qtd} un.?\n\n📦 ${prod.produto}\nEstoque: ${prod.quantidade} → ${prod.quantidade + qtd}`;
  } else if (acao === "ajuste_preco") {
    textoResumo = `Alterar PREÇO?\n\n📦 ${prod.produto}\nDe ${formatarMoeda(prod.preco)} → ${formatarMoeda(novoPreco)}`;
  }

  const msgEl = adicionarMensagem(textoResumo, "bot");
  const acoesDiv = document.createElement("div");
  acoesDiv.className = "acoes-confirm";

  const btnOk = document.createElement("button");
  btnOk.type = "button";
  btnOk.className = "btn-confirmar";
  btnOk.textContent = "Confirmar";

  const btnCancel = document.createElement("button");
  btnCancel.type = "button";
  btnCancel.className = "btn-cancelar";
  btnCancel.textContent = "Cancelar";

  btnCancel.addEventListener("click", () => {
    acoesDiv.remove();
    adicionarMensagem("Operação cancelada.", "bot");
  });

  btnOk.addEventListener("click", async () => {
    btnOk.disabled = true;
    btnOk.textContent = "Salvando...";
    btnCancel.remove();

    const resp = await enviarAcao({
      acao,
      id: prod.id,
      produto: prod.produto,
      quantidade: qtd,
      preco: novoPreco,
    });

    acoesDiv.remove();

    if (!resp || !resp.ok) {
      adicionarMensagem(`❌ Erro: ${resp ? resp.erro : "Sem resposta"}`, "bot");
      return;
    }

    if (acao === "ajuste_preco") {
      prod.preco = resp.preco_atual;
      adicionarMensagem(`✅ Preço de "${prod.produto}" atualizado para ${formatarMoeda(prod.preco)}!`, "bot");
    } else {
      prod.quantidade = resp.quantidade_atual;
      const aviso =
        prod.quantidade <= prod.estoque_minimo
          ? `\n⚠️ Atenção: estoque baixo (${prod.quantidade} un.)!`
          : "";
      adicionarMensagem(
        `✅ Salvo na planilha!\n${prod.produto}: agora tem ${prod.quantidade} un.${aviso}`,
        "bot"
      );
    }
  });

  acoesDiv.appendChild(btnOk);
  acoesDiv.appendChild(btnCancel);
  msgEl.appendChild(acoesDiv);
  rolarChat();
}

// === INTERFACE DO CHAT ===
function adicionarMensagem(texto, tipo) {
  const div = document.createElement("div");
  div.className = `msg ${tipo}`;
  div.textContent = texto;
  chatEl.appendChild(div);
  rolarChat();
  return div;
}

function rolarChat() {
  chatEl.scrollTop = chatEl.scrollHeight;
}