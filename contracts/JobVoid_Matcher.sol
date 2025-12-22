pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract TalentMatcher is ZamaEthereumConfig {
    
    struct JobData {
        string title;                    
        euint32 encryptedRequirements;        
        uint256 salary;          
        uint256 experience;          
        string description;            
        address employer;               
        uint256 timestamp;             
        uint32 decryptedRequirements; 
        bool isMatched; 
    }
    
    struct CandidateData {
        string name;                    
        euint32 encryptedSkills;        
        uint256 experience;          
        uint256 salaryExpectation;          
        string resume;            
        address candidate;               
        uint256 timestamp;             
        uint32 decryptedSkills; 
        bool isMatched; 
    }
    
    mapping(string => JobData) public jobData;
    mapping(string => CandidateData) public candidateData;
    
    string[] public jobIds;
    string[] public candidateIds;
    
    event JobCreated(string indexed jobId, address indexed employer);
    event CandidateRegistered(string indexed candidateId, address indexed candidate);
    event MatchVerified(string indexed jobId, string indexed candidateId, uint32 matchScore);
    
    constructor() ZamaEthereumConfig() {
    }
    
    function createJob(
        string calldata jobId,
        string calldata title,
        externalEuint32 encryptedRequirements,
        bytes calldata inputProof,
        uint256 salary,
        uint256 experience,
        string calldata description
    ) external {
        require(bytes(jobData[jobId].title).length == 0, "Job already exists");
        
        require(FHE.isInitialized(FHE.fromExternal(encryptedRequirements, inputProof)), "Invalid encrypted input");
        
        jobData[jobId] = JobData({
            title: title,
            encryptedRequirements: FHE.fromExternal(encryptedRequirements, inputProof),
            salary: salary,
            experience: experience,
            description: description,
            employer: msg.sender,
            timestamp: block.timestamp,
            decryptedRequirements: 0,
            isMatched: false
        });
        
        FHE.allowThis(jobData[jobId].encryptedRequirements);
        FHE.makePubliclyDecryptable(jobData[jobId].encryptedRequirements);
        
        jobIds.push(jobId);
        
        emit JobCreated(jobId, msg.sender);
    }
    
    function registerCandidate(
        string calldata candidateId,
        string calldata name,
        externalEuint32 encryptedSkills,
        bytes calldata inputProof,
        uint256 experience,
        uint256 salaryExpectation,
        string calldata resume
    ) external {
        require(bytes(candidateData[candidateId].name).length == 0, "Candidate already exists");
        
        require(FHE.isInitialized(FHE.fromExternal(encryptedSkills, inputProof)), "Invalid encrypted input");
        
        candidateData[candidateId] = CandidateData({
            name: name,
            encryptedSkills: FHE.fromExternal(encryptedSkills, inputProof),
            experience: experience,
            salaryExpectation: salaryExpectation,
            resume: resume,
            candidate: msg.sender,
            timestamp: block.timestamp,
            decryptedSkills: 0,
            isMatched: false
        });
        
        FHE.allowThis(candidateData[candidateId].encryptedSkills);
        FHE.makePubliclyDecryptable(candidateData[candidateId].encryptedSkills);
        
        candidateIds.push(candidateId);
        
        emit CandidateRegistered(candidateId, msg.sender);
    }
    
    function verifyMatch(
        string calldata jobId, 
        string calldata candidateId,
        bytes memory abiEncodedMatchScore,
        bytes memory matchProof
    ) external {
        require(bytes(jobData[jobId].title).length > 0, "Job does not exist");
        require(bytes(candidateData[candidateId].name).length > 0, "Candidate does not exist");
        require(!jobData[jobId].isMatched, "Job already matched");
        require(!candidateData[candidateId].isMatched, "Candidate already matched");
        
        bytes32[] memory cts = new bytes32[](2);
        cts[0] = FHE.toBytes32(jobData[jobId].encryptedRequirements);
        cts[1] = FHE.toBytes32(candidateData[candidateId].encryptedSkills);
        
        FHE.checkSignatures(cts, abiEncodedMatchScore, matchProof);
        
        uint32 matchScore = abi.decode(abiEncodedMatchScore, (uint32));
        
        jobData[jobId].isMatched = true;
        candidateData[candidateId].isMatched = true;
        
        emit MatchVerified(jobId, candidateId, matchScore);
    }
    
    function getJob(string calldata jobId) external view returns (
        string memory title,
        uint256 salary,
        uint256 experience,
        string memory description,
        address employer,
        uint256 timestamp,
        bool isMatched
    ) {
        require(bytes(jobData[jobId].title).length > 0, "Job does not exist");
        JobData storage data = jobData[jobId];
        
        return (
            data.title,
            data.salary,
            data.experience,
            data.description,
            data.employer,
            data.timestamp,
            data.isMatched
        );
    }
    
    function getCandidate(string calldata candidateId) external view returns (
        string memory name,
        uint256 experience,
        uint256 salaryExpectation,
        string memory resume,
        address candidate,
        uint256 timestamp,
        bool isMatched
    ) {
        require(bytes(candidateData[candidateId].name).length > 0, "Candidate does not exist");
        CandidateData storage data = candidateData[candidateId];
        
        return (
            data.name,
            data.experience,
            data.salaryExpectation,
            data.resume,
            data.candidate,
            data.timestamp,
            data.isMatched
        );
    }
    
    function getAllJobIds() external view returns (string[] memory) {
        return jobIds;
    }
    
    function getAllCandidateIds() external view returns (string[] memory) {
        return candidateIds;
    }
    
    function isAvailable() public pure returns (bool) {
        return true;
    }
}