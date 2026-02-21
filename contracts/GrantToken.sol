// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

contract GrantToken is ERC20, Ownable {
    
    constructor() ERC20("GrantDAO Token", "GDT") Ownable(msg.sender) {}

    // Functie pentru a emite tokeni (minting)
    // Doar contractele autorizate (Campaniile) vor putea apela asta
    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount);
    }
}