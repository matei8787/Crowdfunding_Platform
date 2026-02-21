// Variabile globale
let provider;
let signer;
let factoryContract;

// Initializare
async function connectWallet() {
    if (!window.ethereum) {
        alert("Te rog instaleaza MetaMask!");
        return;
    }

    try {
        // 1. Conectare la Provider (MetaMask)
        provider = new ethers.BrowserProvider(window.ethereum);
        
        // 2. Cerem acces la conturi
        await provider.send("eth_requestAccounts", []);
        signer = await provider.getSigner();
        
        // 3. Afisam adresa
        const address = await signer.getAddress();
        document.getElementById("connectBtn").style.display = "none";
        document.getElementById("userAddress").style.display = "inline";
        document.getElementById("userAddress").innerText = "👤 " + address.substring(0,6) + "..." + address.substring(38);

        // 4. Initializam Contractul Factory
        factoryContract = new ethers.Contract(CONFIG.factory_address, CONFIG.factory_abi, signer);
        
        // 5. Incarcam campaniile
        loadCampaigns();

    } catch (error) {
        console.error(error);
        alert("Eroare la conectare: " + error.message);
    }
}

async function createCampaign() {
    if (!factoryContract) return alert("Conecteaza wallet-ul intai!");
    
    const goalEth = document.getElementById("goalInput").value;
    if (!goalEth) return alert("Introdu o suma!");

    try {
        // Convertim ETH in Wei
        const goalWei = ethers.parseEther(goalEth);
        
        const tx = await factoryContract.createCampaign(goalWei);
        alert("Tranzactie trimisa! Asteapta confirmarea...");
        
        await tx.wait(); // Asteptam minarea
        alert("Campanie creata cu succes!");
        loadCampaigns(); // Reincarcam lista
        
    } catch (error) {
        console.error(error);
        alert("Eroare: " + (error.reason || error.message));
    }
}

async function loadCampaigns() {
    if (!factoryContract) return;

    const container = document.getElementById("campaignsContainer");
    container.innerHTML = "Incarc campaniile...";

    try {
        // Luam lista de adrese de la Factory
        const campaignsAddresses = await factoryContract.getDeployedCampaigns();
        
        container.innerHTML = ""; // Curatam containerul

        if (campaignsAddresses.length === 0) {
            container.innerHTML = "<p>Nu exista campanii inca.</p>";
            return;
        }

        // Luam detaliile pentru fiecare campanie (invers, ca sa vedem cele noi primele)
        for (let i = campaignsAddresses.length - 1; i >= 0; i--) {
            const address = campaignsAddresses[i];
            await renderCampaign(address);
        }

    } catch (error) {
        console.error(error);
        container.innerHTML = "Eroare la incarcare.";
    }
}

async function renderCampaign(address) {
    const container = document.getElementById("campaignsContainer");
    
    // Conectam contractul (doar read-only momentan)
    const campaignContract = new ethers.Contract(address, CONFIG.campaign_abi, provider);
    
    // Citim datele
    const summary = await campaignContract.getSummary();
    const goal = ethers.formatEther(summary[0]);
    const raised = ethers.formatEther(summary[1]);
    const requestsCount = summary[2];
    const manager = summary[3]; // Adresa managerului

    // Verificam daca utilizatorul curent este managerul acestei campanii
    let isManager = false;
    if (signer) {
        const userAddress = await signer.getAddress();
        // Trebuie sa comparam adresele (toLower case ca sa fim siguri)
        if (userAddress.toLowerCase() === manager.toLowerCase()) {
            isManager = true;
        }
    }

    // HTML-ul Cardului
    const card = document.createElement("div");
    card.className = "campaign-card";
    
    // Construim HTML-ul de baza
    let htmlContent = `
        <div style="display:flex; justify-content:space-between;">
            <h3>Campanie <span style="font-size:0.8em; color:#666">${address.substring(0,6)}...</span></h3>
            ${isManager ? '<span style="background:gold; padding:2px 5px; font-size:0.8em; border:1px solid #000;">👑 ESTI MANAGER</span>' : ''}
        </div>
        <p><strong>Manager:</strong> ${manager.substring(0,6)}...</p>
        <p><strong>Progres:</strong> ${raised} ETH / ${goal} ETH</p>
        <progress value="${raised}" max="${goal}" style="width:100%"></progress>
    `;

    // Sectiunea de Donare (pentru toata lumea)
    htmlContent += `
        <div style="margin-top: 10px; display: flex; gap: 5px; border-top: 1px solid #eee; padding-top:10px;">
            <input type="number" placeholder="0.01" step="0.01" id="donate-${address}" style="width: 100px;">
            <button onclick="donateTo('${address}')">Doneaza</button>
        </div>
    `;

    // Sectiunea SPECIALA de Retragere (DOAR PENTRU MANAGER)
    if (isManager) {
        htmlContent += `
            <div style="background-color: #f9f9d2; padding: 10px; margin-top: 10px; border: 1px dashed orange;">
                <h4>⚠️ Zona Manager</h4>
                <p style="font-size: 0.8em;">Contractul cere 2 pasi: Creare Cerere -> Plata.</p>
                <div style="display: flex; gap: 5px;">
                    <input type="text" id="desc-${address}" placeholder="Motiv (ex: Laptop)" style="width: 100px;">
                    <input type="number" id="withdraw-${address}" placeholder="Suma ETH" style="width: 80px;">
                    <button onclick="withdrawFrom('${address}')" style="background: orange; color: black;">Retrage Fonduri</button>
                </div>
            </div>
        `;
    }

    card.innerHTML = htmlContent;
    container.appendChild(card);
}

// Functia noua pentru retragere (Two-Step Process)
window.withdrawFrom = async (address) => {
    if (!signer) return alert("Conecteaza wallet-ul!");

    const amountEth = document.getElementById(`withdraw-${address}`).value;
    const description = document.getElementById(`desc-${address}`).value;

    if (!amountEth || !description) return alert("Completeaza suma si motivul!");

    try {
        const campaignContract = new ethers.Contract(address, CONFIG.campaign_abi, signer);
        const amountWei = ethers.parseEther(amountEth);
        const userAddress = await signer.getAddress();

        // PASUL 1: Cream cererea (Create Request)
        alert("PASUL 1/2: Confirma crearea cererii de retragere in MetaMask.");
        const tx1 = await campaignContract.createRequest(description, amountWei, userAddress);
        await tx1.wait();
        
        // Luam indexul noii cereri (este ultima din lista)
        // Nota: Asta e un mod simplist, in productie am citi events, dar aici merge
        const summary = await campaignContract.getSummary();
        const requestsCount = summary[2]; // Numarul total de cereri
        const requestIndex = Number(requestsCount) - 1; // Indexul ultimei cereri (0-based)

        // PASUL 2: Executam plata (Pay Request)
        alert(`PASUL 2/2: Cerere creata (Index ${requestIndex}). Acum confirma transferul efectiv.`);
        const tx2 = await campaignContract.payRequest(requestIndex);
        await tx2.wait();

        alert("Succes! Banii au fost transferati in wallet-ul tau.");
        loadCampaigns(); // Refresh

    } catch (error) {
        console.error(error);
        alert("Eroare: " + (error.reason || error.message));
    }
};

// Functie globala pentru donatie (trebuie atasata la window ca sa mearga din HTML string)
window.donateTo = async (address) => {
    if (!signer) return alert("Conecteaza wallet-ul!");

    const amountEth = document.getElementById(`donate-${address}`).value;
    if (!amountEth) return alert("Introdu suma!");

    try {
        const campaignContract = new ethers.Contract(address, CONFIG.campaign_abi, signer);
        const amountWei = ethers.parseEther(amountEth);

        const tx = await campaignContract.contribute({ value: amountWei });
        alert("Donatie initiata... asteapta confirmarea.");
        
        await tx.wait();
        alert("Multumim pentru donatie!");
        loadCampaigns(); // Refresh la UI

    } catch (error) {
        console.error(error);
        alert("Eroare: " + (error.reason || error.message));
    }
};