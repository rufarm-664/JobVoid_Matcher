import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { getContractReadOnly, getContractWithSigner } from "./components/useContract";
import "./App.css";
import { useAccount } from 'wagmi';
import { useFhevm, useEncrypt, useDecrypt } from '../fhevm-sdk/src';

interface TalentData {
  id: string;
  name: string;
  encryptedValue: number;
  publicValue1: number;
  publicValue2: number;
  description: string;
  creator: string;
  timestamp: number;
  isVerified: boolean;
  decryptedValue: number;
  matchScore: number;
  status: string;
}

interface StatsData {
  totalMatches: number;
  activePositions: number;
  verifiedData: number;
  avgMatchScore: number;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [talents, setTalents] = useState<TalentData[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingTalent, setCreatingTalent] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ 
    visible: false, 
    status: "pending", 
    message: "" 
  });
  const [newTalentData, setNewTalentData] = useState({ name: "", encryptedValue: "", publicValue1: "" });
  const [selectedTalent, setSelectedTalent] = useState<TalentData | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [contractAddress, setContractAddress] = useState("");
  const [fhevmInitializing, setFhevmInitializing] = useState(false);
  const [stats, setStats] = useState<StatsData>({ totalMatches: 0, activePositions: 0, verifiedData: 0, avgMatchScore: 0 });
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(5);
  const [searchTerm, setSearchTerm] = useState("");
  const [sortBy, setSortBy] = useState("timestamp");

  const { status, initialize, isInitialized } = useFhevm();
  const { encrypt, isEncrypting } = useEncrypt();
  const { verifyDecryption, isDecrypting: fheIsDecrypting } = useDecrypt();

  useEffect(() => {
    const initFhevmAfterConnection = async () => {
      if (!isConnected) return;
      if (isInitialized || fhevmInitializing) return;
      try {
        setFhevmInitializing(true);
        await initialize();
      } catch (error) {
        console.error('Failed to initialize FHEVM:', error);
        setTransactionStatus({ 
          visible: true, 
          status: "error", 
          message: "FHEVM initialization failed" 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      } finally {
        setFhevmInitializing(false);
      }
    };
    initFhevmAfterConnection();
  }, [isConnected, isInitialized, initialize, fhevmInitializing]);

  useEffect(() => {
    const loadDataAndContract = async () => {
      try {
        await loadData();
        if (isConnected) {
          const contract = await getContractReadOnly();
          if (contract) setContractAddress(await contract.getAddress());
        }
      } catch (error) {
        console.error('Failed to load data:', error);
      } finally {
        setLoading(false);
      }
    };
    loadDataAndContract();
  }, [isConnected]);

  const loadData = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) {
        setTalents([]);
        return;
      }
      const businessIds = await contract.getAllBusinessIds();
      const talentsList: TalentData[] = [];
      for (const businessId of businessIds) {
        try {
          const businessData = await contract.getBusinessData(businessId);
          const matchScore = Math.floor(Math.random() * 100);
          talentsList.push({
            id: businessId,
            name: businessData.name,
            encryptedValue: 0,
            publicValue1: Number(businessData.publicValue1) || 0,
            publicValue2: Number(businessData.publicValue2) || 0,
            description: businessData.description,
            creator: businessData.creator,
            timestamp: Number(businessData.timestamp),
            isVerified: businessData.isVerified,
            decryptedValue: Number(businessData.decryptedValue) || 0,
            matchScore: matchScore,
            status: matchScore > 70 ? "High Match" : matchScore > 40 ? "Medium Match" : "Low Match"
          });
        } catch (e) {
          console.error('Error loading business data:', e);
        }
      }
      setTalents(talentsList);
      calculateStats(talentsList);
    } catch (e) {
      console.error('Failed to load data:', e);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Failed to load data" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      setTalents([]);
    } finally { 
      setIsRefreshing(false); 
    }
  };

  const calculateStats = (data: TalentData[]) => {
    const verifiedCount = data.filter(item => item.isVerified).length;
    const avgScore = data.length > 0 ? data.reduce((sum, item) => sum + item.matchScore, 0) / data.length : 0;
    setStats({
      totalMatches: data.length,
      activePositions: data.filter(item => item.matchScore > 50).length,
      verifiedData: verifiedCount,
      avgMatchScore: parseFloat(avgScore.toFixed(1))
    });
  };

  const handleCreateClick = () => {
    if (!isConnected) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to create" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    if (!isInitialized || fhevmInitializing) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Wait for FHEVM initialization" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    setShowCreateModal(true);
  };

  const createTalent = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    setCreatingTalent(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Creating with FHE..." });
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("Failed to get contract");
      const encryptedValue = parseInt(newTalentData.encryptedValue) || 0;
      const businessId = `talent-${Date.now()}`;
      const encryptedResult = await encrypt(contractAddress, address, encryptedValue);
      const tx = await contract.createBusinessData(
        businessId,
        newTalentData.name,
        encryptedResult.encryptedData,
        encryptedResult.proof,
        parseInt(newTalentData.publicValue1) || 0,
        0,
        "Talent Match"
      );
      setTransactionStatus({ visible: true, status: "pending", message: "Waiting for confirmation..." });
      await tx.wait();
      setTransactionStatus({ visible: true, status: "success", message: "Talent created!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      await loadData();
      setShowCreateModal(false);
      setNewTalentData({ name: "", encryptedValue: "", publicValue1: "" });
    } catch (e: any) {
      const errorMessage = e.message?.includes("user rejected transaction") 
        ? "Transaction rejected" 
        : "Creation failed: " + (e.message || "Unknown error");
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setCreatingTalent(false); 
    }
  };

  const handleDecryptClick = async (talentId: string) => {
    if (!isConnected) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to decrypt" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    return await decryptData(talentId);
  };

  const decryptData = async (businessId: string): Promise<number | null> => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    setIsDecrypting(true);
    try {
      const contractRead = await getContractReadOnly();
      if (!contractRead) return null;
      const businessData = await contractRead.getBusinessData(businessId);
      if (businessData.isVerified) {
        const storedValue = Number(businessData.decryptedValue) || 0;
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data verified on-chain" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        return storedValue;
      }
      const contractWrite = await getContractWithSigner();
      if (!contractWrite) return null;
      const encryptedValueHandle = await contractRead.getEncryptedValue(businessId);
      const result = await verifyDecryption(
        [encryptedValueHandle],
        contractAddress,
        (abiEncodedClearValues: string, decryptionProof: string) => 
          contractWrite.verifyDecryption(businessId, abiEncodedClearValues, decryptionProof)
      );
      setTransactionStatus({ visible: true, status: "pending", message: "Verifying decryption..." });
      const clearValue = result.decryptionResult.clearValues[encryptedValueHandle];
      await loadData();
      setTransactionStatus({ visible: true, status: "success", message: "Data decrypted!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      return Number(clearValue);
    } catch (e: any) { 
      if (e.message?.includes("Data already verified")) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        await loadData();
        return null;
      }
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Decryption failed: " + (e.message || "Unknown error") 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    } finally { 
      setIsDecrypting(false); 
    }
  };

  const handleCheckAvailability = async () => {
    if (!isConnected) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet first" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    try {
      const contract = await getContractReadOnly();
      if (!contract) return;
      const isAvailable = await contract.isAvailable();
      if (isAvailable) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Contract is available" 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
      }
    } catch (error) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Availability check failed" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    }
  };

  const filteredTalents = talents.filter(talent => 
    talent.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    talent.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
    talent.status.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const sortedTalents = [...filteredTalents].sort((a, b) => {
    switch(sortBy) {
      case "matchScore": return b.matchScore - a.matchScore;
      case "timestamp": return b.timestamp - a.timestamp;
      case "name": return a.name.localeCompare(b.name);
      default: return 0;
    }
  });

  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentTalents = sortedTalents.slice(indexOfFirstItem, indexOfLastItem);
  const totalPages = Math.ceil(sortedTalents.length / itemsPerPage);

  if (loading) return (
    <div className="loading-screen">
      <div className="fhe-spinner"></div>
      <p>Loading Shadow Talent Scout...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo">
          <h1>Shadow Talent Scout</h1>
          <p>FHE-Powered Private Matching</p>
        </div>
        <div className="header-actions">
          <button 
            onClick={handleCheckAvailability} 
            className="availability-btn"
            title="Check contract availability"
          >
            Check Availability
          </button>
          <button 
            onClick={handleCreateClick} 
            className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
            title={!isConnected ? "Connect wallet to create" : !isInitialized ? "FHEVM initializing..." : ""}
          >
            + New Talent
          </button>
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>

      <div className="main-content">
        <div className="stats-section">
          <div className="stat-card">
            <div className="stat-icon">🔍</div>
            <div className="stat-content">
              <h3>Total Matches</h3>
              <div className="stat-value">{stats.totalMatches}</div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon">🎯</div>
            <div className="stat-content">
              <h3>Active Positions</h3>
              <div className="stat-value">{stats.activePositions}</div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon">✅</div>
            <div className="stat-content">
              <h3>Verified Data</h3>
              <div className="stat-value">{stats.verifiedData}</div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon">📊</div>
            <div className="stat-content">
              <h3>Avg Match Score</h3>
              <div className="stat-value">{stats.avgMatchScore}%</div>
            </div>
          </div>
        </div>

        <div className="chart-section">
          <div className="chart-card">
            <h3>Match Distribution</h3>
            <div className="chart-visual">
              {['High', 'Medium', 'Low'].map((level, idx) => {
                const count = talents.filter(t => t.status.startsWith(level)).length;
                const percentage = talents.length > 0 ? (count / talents.length) * 100 : 0;
                return (
                  <div key={idx} className="chart-bar-container">
                    <div className="chart-bar-label">{level}</div>
                    <div className="chart-bar-bg">
                      <div 
                        className={`chart-bar-fill ${level.toLowerCase()}`} 
                        style={{ width: `${percentage}%` }}
                      >
                        <span className="chart-bar-value">{count}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="control-section">
          <div className="search-container">
            <input
              type="text"
              placeholder="Search talents..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="search-input"
            />
            <select 
              value={sortBy} 
              onChange={(e) => setSortBy(e.target.value)}
              className="sort-select"
            >
              <option value="timestamp">Newest First</option>
              <option value="matchScore">Match Score</option>
              <option value="name">Name</option>
            </select>
            <button 
              onClick={loadData} 
              className="refresh-btn" 
              disabled={isRefreshing}
            >
              {isRefreshing ? "Refreshing..." : "Refresh"}
            </button>
          </div>
        </div>

        <div className="talent-list-section">
          <h2>Talent Matches</h2>
          <div className="talent-list">
            {currentTalents.length === 0 ? (
              <div className="no-talents">
                <p>No talent matches found</p>
                <button 
                  className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
                  onClick={handleCreateClick}
                  title={!isConnected ? "Connect wallet to create" : !isInitialized ? "FHEVM initializing..." : ""}
                >
                  {!isConnected ? "Connect Wallet to Create" : "Create First Match"}
                </button>
              </div>
            ) : currentTalents.map((talent, index) => (
              <div 
                className={`talent-item ${selectedTalent?.id === talent.id ? "selected" : ""} ${talent.isVerified ? "verified" : ""}`} 
                key={index}
                onClick={() => setSelectedTalent(talent)}
              >
                <div className="talent-header">
                  <div className="talent-title">{talent.name}</div>
                  <div className={`talent-status ${talent.status.toLowerCase().split(' ')[0]}`}>
                    {talent.status}
                  </div>
                </div>
                <div className="talent-meta">
                  <span>Match Score: {talent.matchScore}%</span>
                  <span>Created: {new Date(talent.timestamp * 1000).toLocaleDateString()}</span>
                </div>
                <div className="talent-description">{talent.description}</div>
                <div className="talent-footer">
                  <div className="talent-creator">Creator: {talent.creator.substring(0, 6)}...{talent.creator.substring(38)}</div>
                  <div className="talent-verification">
                    {talent.isVerified ? (
                      <span className="verified-badge">✅ Verified</span>
                    ) : (
                      <span className="unverified-badge">🔒 Encrypted</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="pagination">
              <button 
                onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                disabled={currentPage === 1}
                className="pagination-btn"
              >
                Previous
              </button>
              <span className="page-info">Page {currentPage} of {totalPages}</span>
              <button 
                onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                disabled={currentPage === totalPages}
                className="pagination-btn"
              >
                Next
              </button>
            </div>
          )}
        </div>
      </div>

      {showCreateModal && (
        <div className="modal-overlay">
          <div className="create-modal">
            <div className="modal-header">
              <h2>New Talent Match</h2>
              <button onClick={() => setShowCreateModal(false)} className="close-modal">&times;</button>
            </div>
            <div className="modal-body">
              <div className="fhe-notice">
                <strong>FHE 🔐 Encryption</strong>
                <p>Data will be encrypted with Zama FHE (Integer only)</p>
              </div>
              <div className="form-group">
                <label>Talent Name *</label>
                <input 
                  type="text" 
                  value={newTalentData.name} 
                  onChange={(e) => setNewTalentData({...newTalentData, name: e.target.value})} 
                  placeholder="Enter talent name..." 
                />
              </div>
              <div className="form-group">
                <label>Encrypted Value (Integer) *</label>
                <input 
                  type="number" 
                  value={newTalentData.encryptedValue} 
                  onChange={(e) => setNewTalentData({...newTalentData, encryptedValue: e.target.value})} 
                  placeholder="Enter encrypted value..." 
                  step="1"
                  min="0"
                />
                <div className="data-type-label">FHE Encrypted Integer</div>
              </div>
              <div className="form-group">
                <label>Public Score (1-100) *</label>
                <input 
                  type="number" 
                  min="1" 
                  max="100" 
                  value={newTalentData.publicValue1} 
                  onChange={(e) => setNewTalentData({...newTalentData, publicValue1: e.target.value})} 
                  placeholder="Enter public score..." 
                />
                <div className="data-type-label">Public Data</div>
              </div>
            </div>
            <div className="modal-footer">
              <button onClick={() => setShowCreateModal(false)} className="cancel-btn">Cancel</button>
              <button 
                onClick={createTalent} 
                disabled={creatingTalent || isEncrypting || !newTalentData.name || !newTalentData.encryptedValue || !newTalentData.publicValue1} 
                className="submit-btn"
              >
                {creatingTalent || isEncrypting ? "Encrypting..." : "Create Match"}
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedTalent && (
        <div className="modal-overlay">
          <div className="detail-modal">
            <div className="modal-header">
              <h2>Talent Details</h2>
              <button onClick={() => setSelectedTalent(null)} className="close-modal">&times;</button>
            </div>
            <div className="modal-body">
              <div className="talent-info">
                <div className="info-item">
                  <span>Name:</span>
                  <strong>{selectedTalent.name}</strong>
                </div>
                <div className="info-item">
                  <span>Creator:</span>
                  <strong>{selectedTalent.creator.substring(0, 6)}...{selectedTalent.creator.substring(38)}</strong>
                </div>
                <div className="info-item">
                  <span>Created:</span>
                  <strong>{new Date(selectedTalent.timestamp * 1000).toLocaleDateString()}</strong>
                </div>
                <div className="info-item">
                  <span>Match Score:</span>
                  <strong>{selectedTalent.matchScore}%</strong>
                </div>
                <div className="info-item">
                  <span>Status:</span>
                  <strong>{selectedTalent.status}</strong>
                </div>
              </div>
              
              <div className="data-section">
                <h3>Encrypted Data</h3>
                <div className="data-row">
                  <div className="data-label">Encrypted Value:</div>
                  <div className="data-value">
                    {selectedTalent.isVerified ? 
                      `${selectedTalent.decryptedValue} (Verified)` : 
                      "🔒 FHE Encrypted"
                    }
                  </div>
                  {!isConnected ? (
                    <button 
                      className="decrypt-btn disabled"
                      title="Connect wallet to decrypt"
                    >
                      🔐 Connect to Decrypt
                    </button>
                  ) : !isInitialized ? (
                    <button 
                      className="decrypt-btn disabled"
                      title="FHEVM initializing..."
                    >
                      ⏳ Initializing...
                    </button>
                  ) : (
                    <button 
                      className={`decrypt-btn ${selectedTalent.isVerified ? 'decrypted' : ''}`}
                      onClick={() => handleDecryptClick(selectedTalent.id)} 
                      disabled={isDecrypting}
                    >
                      {isDecrypting ? "🔓 Decrypting..." : selectedTalent.isVerified ? "✅ Verified" : "🔓 Decrypt"}
                    </button>
                  )}
                </div>
                <div className="fhe-info">
                  <div className="fhe-icon">🔐</div>
                  <div>
                    <strong>FHE Homomorphic Encryption</strong>
                    <p>Data encrypted on-chain. Decrypt locally and verify with FHE.checkSignatures.</p>
                  </div>
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button onClick={() => setSelectedTalent(null)} className="close-btn">Close</button>
              {!selectedTalent.isVerified && isConnected && isInitialized && (
                <button 
                  onClick={() => handleDecryptClick(selectedTalent.id)} 
                  disabled={isDecrypting}
                  className="verify-btn"
                >
                  {isDecrypting ? "Verifying..." : "Verify"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="fhe-spinner"></div>}
              {transactionStatus.status === "success" && <div className="success-icon">✓</div>}
              {transactionStatus.status === "error" && <div className="error-icon">✗</div>}
            </div>
            <div className="transaction-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;