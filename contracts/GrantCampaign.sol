// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

import "./GrantToken.sol";

contract GrantCampaign {
    
    // Structuri de date
    struct Request {
        string description;
        uint256 value;
        address payable recipient;
        bool complete;
    }

    // BIFAM: Address si Mappings [cite: 7]
    address public manager;
    uint256 public goal;
    uint256 public raisedAmount;
    GrantToken public tokenReward;
    
    mapping(address => uint256) public contributors;
    Request[] public requests;

    // BIFAM: Events [cite: 8]
    event DonationReceived(address indexed donor, uint256 amount);
    event FundsWithdrawn(address recipient, uint256 amount);

    // BIFAM: Modifiers [cite: 9]
    modifier onlyManager() {
        require(msg.sender == manager, "Doar managerul poate face asta!");
        _;
    }

    constructor(uint256 _goal, address _manager, address _tokenAddress) {
        goal = _goal;
        manager = _manager;
        tokenReward = GrantToken(_tokenAddress);
    }

    // BIFAM: Transfer de ETH (payable) [cite: 11]
    function contribute() external payable {
        require(msg.value > 0, "Trebuie sa donezi ceva!");

        contributors[msg.sender] += msg.value;
        raisedAmount += msg.value;
        
        // BONUS: Interactiune cu Token (dam 1 token pt fiecare wei donat - simplificare)
        tokenReward.mint(msg.sender, msg.value); 

        emit DonationReceived(msg.sender, msg.value);
    }

    // BIFAM: Exemplu functie external [cite: 10]
    function createRequest(string memory _desc, uint256 _val, address payable _rec) external onlyManager {
        Request memory newRequest = Request({
            description: _desc,
            value: _val,
            recipient: _rec,
            complete: false
        });
        requests.push(newRequest);
    }

    function payRequest(uint256 index) external onlyManager {
        Request storage request = requests[index];
        require(!request.complete, "Cerere deja platita");
        require(raisedAmount >= request.value, "Fonduri insuficiente");

        request.recipient.transfer(request.value); // Transfer efectiv de ETH
        request.complete = true;

        emit FundsWithdrawn(request.recipient, request.value);
    }
    
    // BIFAM: Functie Pure (calcule matematice simple fara citire din blockchain) [cite: 10]
    function getSummary() external view returns (uint256, uint256, uint256, address) {
        return (goal, raisedAmount, requests.length, manager);
    }
}