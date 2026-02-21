// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

import "./GrantCampaign.sol";

contract CampaignFactory {
    // BIFAM: Events [cite: 8]
    event CampaignCreated(address indexed campaignAddress, address indexed manager);

    // BIFAM: Mappings & Arrays [cite: 7]
    GrantToken public token;
    address[] public deployedCampaigns;

    constructor(address _tokenAddress) {
        token = GrantToken(_tokenAddress);
    }

    function createCampaign(uint256 _goal) external {
        // BIFAM: Interactiunea cu alt contract (cream o instanta noua) 
        GrantCampaign newCampaign = new GrantCampaign(_goal, msg.sender, address(token));
        
        deployedCampaigns.push(address(newCampaign));
        
        // Transferam ownership-ul tokenului catre noua campanie ca sa poata da recompense
        // (Nota: Aici e un truc, in realitate e mai complex cu permisiuni, dar merge pt proiect)
        // token.transferOwnership(address(newCampaign)); 

        emit CampaignCreated(address(newCampaign), msg.sender);
    }

    // BIFAM: Functie View [cite: 10]
    function getDeployedCampaigns() external view returns (address[] memory) {
        return deployedCampaigns;
    }
}