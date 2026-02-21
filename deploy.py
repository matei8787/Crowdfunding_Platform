import json
import os
from web3 import Web3
from solcx import compile_standard, install_solc
from dotenv import load_dotenv

load_dotenv()

# 1. Configurare Generala
print("Se initializeaza...")
install_solc("0.8.20")

# Citim variabilele din .env
w3 = Web3(Web3.HTTPProvider(os.getenv("ALCHEMY_URL")))
chain_id = 11155111 # Sepolia
my_address = os.getenv("MY_ADDRESS")
private_key = os.getenv("PRIVATE_KEY")

# Functie ajutatoare pentru citirea fisierelor
def read_file(path):
    with open(path, "r") as file:
        return file.read()

# 2. Citirea Contractelor
grant_token_src = read_file("./contracts/GrantToken.sol")
campaign_src = read_file("./contracts/GrantCampaign.sol")
factory_src = read_file("./contracts/CampaignFactory.sol")

print("Se compileaza contractele (poate dura putin)...")

# 3. Compilare cu Remapping pentru OpenZeppelin
compiled_sol = compile_standard(
    {
        "language": "Solidity",
        "sources": {
            "GrantToken.sol": {"content": grant_token_src},
            "GrantCampaign.sol": {"content": campaign_src},
            "CampaignFactory.sol": {"content": factory_src}
        },
        "settings": {
            "outputSelection": {
                "*": {"*": ["abi", "metadata", "evm.bytecode", "evm.sourceMap"]}
            },
            "remappings": ["@openzeppelin=./node_modules/@openzeppelin"]
        },
    },
    solc_version="0.8.20",
    allow_paths=".", # Permite accesul la folderul curent
)

# Functie pentru deploy
def deploy_contract(contract_name, *args):
    print(f"--- Deploying {contract_name} ---")
    
    # Extragem bytecode si ABI
    bytecode = compiled_sol["contracts"][f"{contract_name}.sol"][contract_name]["evm"]["bytecode"]["object"]
    abi = json.loads(compiled_sol["contracts"][f"{contract_name}.sol"][contract_name]["metadata"])["output"]["abi"]

    # Pregatim contractul
    ContractFactory = w3.eth.contract(abi=abi, bytecode=bytecode)
    
    # Luam nonce-ul (numarul tranzactiei)
    nonce = w3.eth.get_transaction_count(my_address)

    # Construim tranzactia
    # *args sunt argumentele pentru constructor (daca exista)
    transaction = ContractFactory.constructor(*args).build_transaction({
        "chainId": chain_id,
        "from": my_address,
        "nonce": nonce,
        "gasPrice": w3.eth.gas_price
    })

    # Semnam si trimitem
    signed_txn = w3.eth.account.sign_transaction(transaction, private_key=private_key)
    tx_hash = w3.eth.send_raw_transaction(signed_txn.raw_transaction)
    
    print(f"Tranzactie trimisa! Hash: {tx_hash.hex()}")
    print("Se asteapta confirmarea...")
    
    tx_receipt = w3.eth.wait_for_transaction_receipt(tx_hash)
    print(f"{contract_name} deployed la: {tx_receipt.contractAddress}")
    
    return tx_receipt.contractAddress, abi

# --- EXECUȚIA PRINCIPALĂ ---

# A. Deploy GrantToken
token_address, token_abi = deploy_contract("GrantToken")

# B. Deploy CampaignFactory (care primeste adresa Token-ului in constructor)
factory_address, factory_abi = deploy_contract("CampaignFactory", token_address)

# C. Nu facem deploy la GrantCampaign direct, dar avem nevoie de ABI-ul lui pentru Frontend
# Extragem doar ABI-ul pentru GrantCampaign
campaign_abi = json.loads(compiled_sol["contracts"]["GrantCampaign.sol"]["GrantCampaign"]["metadata"])["output"]["abi"]

# 4. Salvare Date pentru Frontend
print("Se salveaza datele in frontend_config.json...")
config_data = {
    "token_address": token_address,
    "token_abi": token_abi,
    "factory_address": factory_address,
    "factory_abi": factory_abi,
    "campaign_abi": campaign_abi # Vom avea nevoie de asta cand citim o campanie creata
}

with open("frontend_config.json", "w") as f:
    json.dump(config_data, f, indent=4)

print("Totul este gata! Poti trece la Frontend.")