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
async function carregarProdutos(primeiraVez, silencioso = false) {
  statusEl.textContent = "Sincronizando planilha...";
  try {
    const res = await fetch(API_URL);
    const data = await res.json();
    if (!data.ok) throw new Error(data.erro || "Erro ao ler planilha");

    produtos = data.produtos || [];
    statusEl.textContent = `${produtos.length} produtos conectados`;

    if (silencioso) return;

    if (primeiraVez) {
      adicionarMensagem(
        `Olá, Ana! ✨ Estou conectado à sua planilha (${produtos.length} itens).\n\n` +
          `Exemplos do que você pode digitar:\n` +
          `• "vendi 2 lip oil"\n` +
          `• "comprei mais 5 base melana"\n` +
          `• "novo Rexona preco 15 qtd 5"\n` +
          `• "quanto tem de bruma?"\n` +
          `• "mudar preço pó banana para 12"`,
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

function capitalizar(str) {
  return str
    .trim()
    .replace(/\s+/g, " ")
    .replace(/(^\w|\s\w)/g, (m) => m.toUpperCase());
}

function buscarProdutos(termo) {
  const stopWords = new Set(["de", "da", "do", "das", "dos", "para", "com", "em", "e", "a", "o"]);
  const palavras = normalizar(termo)
    .split(/\s+/)
    .filter((p) => p.length > 1 && !stopWords.has(p));

  if (palavras.length === 0) return [];

  let exatos = produtos.filter((p) => {
    const nome = normalizar(p.produto);
    return palavras.every((pal) => nome.includes(pal));
  });

  if (exatos.length > 0) return exatos;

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
        `1. Registrar venda (saída):\n"vendi 2 lip oil"\n"vendi mais 1 body splash"\n\n` +
        `2. Repor estoque (entrada):\n"entrou 10 agua micelar"\n"comprei mais 5 base melana"\n\n` +
        `3. Cadastrar produto novo:\n"novo Rexona preco 15 qtd 5"\n"cadastrar Desodorante Rexona 15 5"\n\n` +
        `4. Consultar item:\n"quanto tem de bruma"\n"preço perfume arabe"\n\n` +
        `5. Mudar preço:\n"mudar preço pó banana para 12"\n\n` +
        `6. Relatórios rápidos:\n"resumo", "acabando", "zerados"`,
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

  // Novo produto: "novo Rexona preco 15 qtd 5" ou "cadastrar Rexona 15 5"
  const matchNovo = texto.match(
    /^(?:novo produto|novo|cadastrar|criar)\s+(.+?)(?:\s+(?:preco|valor|r\$)\s*(\d+(?:[.,]\d+)?))?(?:\s+(?:qtd|quantidade|estoque)\s*(\d+))?$/
  );
  if (matchNovo && (texto.includes("preco") || texto.includes("valor") || texto.includes("qtd") || texto.startsWith("novo ") || texto.startsWith("cadastrar "))) {
    // Tenta também o formato curto: "novo Rexona 15 5"
    const matchCurto = texto.match(/^(?:novo produto|novo|cadastrar|criar)\s+(.+?)\s+(\d+(?:[.,]\d+)?)\s+(\d+)$/);
    if (matchCurto && !texto.includes("preco") && !texto.includes("qtd")) {
      const nome = capitalizar(matchCurto[1]);
      const preco = parseFloat(matchCurto[2].replace(",", "."));
      const qtd = parseInt(matchCurto[3], 10);
      confirmarNovoProduto(nome, preco, qtd);
      return;
    }

    const nome = capitalizar(matchNovo[1]);
    const preco = matchNovo[2] ? parseFloat(matchNovo[2].replace(",", ".")) : null;
    const qtd = matchNovo[3] ? parseInt(matchNovo[3], 10) : 0;

    if (preco === null) {
      pedirDadosNovoProduto(nome, qtd);
    } else {
      confirmarNovoProduto(nome, preco, qtd);
    }
    return;
  }

  // Mudar preço: "mudar preco X para 15"
  const matchPreco = texto.match(
    /(?:mudar|alterar|atualizar)?\s*preco\s+(?:de\s+|do\s+|da\s+)?(.+?)\s+(?:para|por|=)\s+(\d+(?:[.,]\d+)?)/
  );
  if (matchPreco) {
    const termo = matchPreco[1];
    const novoPreco = parseFloat(matchPreco[2].replace(",", "."));
    escolherProdutoEExecutar(termo, (prod) => confirmarAcao("ajuste_preco", prod, 0, novoPreco));
    return;
  }

  // Saída: "vendi 2 lip oil" | "vendi mais 2..." | "saiu 3..."
  const matchSaida = texto.match(
    /^(?:vendi|venda|saiu|saida|tirei|tirar|baixa|-)\s*(?:mais\s+)?(\d+)\s+(?:unid(?:ade)?s?\s+(?:de\s+)?|un\s+(?:de\s+)?|de\s+|do\s+|da\s+)?(.+)/
  );
  if (matchSaida) {
    const qtd = parseInt(matchSaida[1], 10);
    const termo = matchSaida[2];
    escolherProdutoEExecutar(termo, (prod) => confirmarAcao("saida", prod, qtd));
    return;
  }

  // Entrada: "entrou 5..." | "comprei mais 5..." | "chegou 10..."
  const matchEntrada = texto.match(
    /^(?:entrou|entrada|chegou|chegaram|comprei|adicionei|adicionar|add|repor|\+)\s*(?:mais\s+)?(\d+)\s+(?:unid(?:ade)?s?\s+(?:de\s+)?|un\s+(?:de\s+)?|de\s+|do\s+|da\s+)?(.+)/
  );
  if (matchEntrada) {
    const qtd = parseInt(matchEntrada[1], 10);
    const termo = matchEntrada[2];
    escolherProdutoEExecutar(termo, (prod) => confirmarAcao("entrada", prod, qtd), {
      permitirCadastro: true,
      qtdInicial: qtd,
    });
    return;
  }

  // Consulta simples
  const termoLimpo = texto
    .replace(/^(quanto tem de|quanto tem|tem|estoque de|estoque|preco de|preco|valor de|valor|ver)\s+/g, "")
    .replace(/\?/g, "")
    .trim();

  const encontrados = buscarProdutos(termoLimpo);
  if (encontrados.length === 0) {
    const msgEl = adicionarMensagem(
      `Não encontrei nenhum produto parecido com "${textoOriginal}".`,
      "bot"
    );
    const opcoesDiv = document.createElement("div");
    opcoesDiv.className = "opcoes";
    const btnNovo = document.createElement("button");
    btnNovo.type = "button";
    btnNovo.className = "btn-opcao";
    btnNovo.textContent = `➕ Cadastrar "${capitalizar(termoLimpo)}" como novo produto`;
    btnNovo.addEventListener("click", () => {
      opcoesDiv.remove();
      pedirDadosNovoProduto(capitalizar(termoLimpo), 0);
    });
    opcoesDiv.appendChild(btnNovo);
    msgEl.appendChild(opcoesDiv);
    rolarChat();
    return;
  }

  const resposta = encontrados
    .slice(0, 8)
    .map((p) => `• ${p.produto}\n  Preço: ${formatarMoeda(p.preco)} | Estoque: ${p.quantidade} un.`)
    .join("\n\n");

  adicionarMensagem(`🔎 Encontrei:\n\n${resposta}`, "bot");
}

function escolherProdutoEExecutar(termo, callback, opcoes = {}) {
  const encontrados = buscarProdutos(termo);
  if (encontrados.length === 0) {
    const msgEl = adicionarMensagem(`Não encontrei nenhum produto com "${termo}".`, "bot");

    if (opcoes.permitirCadastro) {
      const opcoesDiv = document.createElement("div");
      opcoesDiv.className = "opcoes";
      const btnNovo = document.createElement("button");
      btnNovo.type = "button";
      btnNovo.className = "btn-opcao";
      btnNovo.textContent = `➕ Cadastrar "${capitalizar(termo)}" (${opcoes.qtdInicial || 0} un.)`;
      btnNovo.addEventListener("click", () => {
        opcoesDiv.remove();
        pedirDadosNovoProduto(capitalizar(termo), opcoes.qtdInicial || 0);
      });
      opcoesDiv.appendChild(btnNovo);
      msgEl.appendChild(opcoesDiv);
      rolarChat();
    }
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

function pedirDadosNovoProduto(nome, qtdPadrao = 0) {
  const msgEl = adicionarMensagem(`📦 Cadastrar novo produto:\n${nome}\n\nInforme o preço de venda e a quantidade:`, "bot");

  const box = document.createElement("div");
  box.className = "opcoes";
  box.innerHTML = `
    <input type="number" step="0.01" min="0" placeholder="Preço (ex: 15.00)" class="novo-preco" style="padding:8px;border-radius:8px;border:1px solid #8c5e2b;background:#0b0a09;color:#faf5ec;width:100%;" />
    <input type="number" min="0" value="${qtdPadrao}" placeholder="Quantidade inicial" class="novo-qtd" style="padding:8px;border-radius:8px;border:1px solid #8c5e2b;background:#0b0a09;color:#faf5ec;width:100%;" />
    <div class="acoes-confirm">
      <button type="button" class="btn-confirmar">Cadastrar</button>
      <button type="button" class="btn-cancelar">Cancelar</button>
    </div>
  `;

  const inputPreco = box.querySelector(".novo-preco");
  const inputQtd = box.querySelector(".novo-qtd");
  const btnOk = box.querySelector(".btn-confirmar");
  const btnCancel = box.querySelector(".btn-cancelar");

  btnCancel.addEventListener("click", () => {
    box.remove();
    adicionarMensagem("Cadastro cancelado.", "bot");
  });

  btnOk.addEventListener("click", async () => {
    const preco = parseFloat(inputPreco.value.replace(",", ".")) || 0;
    const qtd = parseInt(inputQtd.value, 10) || 0;
    box.remove();
    await confirmarNovoProduto(nome, preco, qtd);
  });

  msgEl.appendChild(box);
  rolarChat();
}

async function confirmarNovoProduto(nome, preco, qtd) {
  adicionarMensagem(`⏳ Cadastrando "${nome}" (${formatarMoeda(preco)} | ${qtd} un.)...`, "bot");
  const resp = await enviarAcao({
    acao: "novo_produto",
    produto: nome,
    preco: preco,
    quantidade: qtd,
    estoque_minimo: 2,
  });

  if (!resp || !resp.ok) {
    adicionarMensagem(`❌ Erro ao cadastrar: ${resp ? resp.erro : "Sem resposta"}`, "bot");
    return;
  }

  adicionarMensagem(`✅ ${resp.mensagem}`, "bot");
  await carregarProdutos(false, true);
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