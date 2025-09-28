// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint32, externalEuint32} from "@fhevm/solidity/lib/FHE.sol";
import {SepoliaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title SignWall - FHE 加密签名墙（单合约实现）
/// @notice 与 Zama 官方 FHEVM 用法保持一致：
/// - 前端使用 instance.createEncryptedInput(...).add32(x).encrypt() 生成 (handle, inputProof)
/// - 合约端用 FHE.fromExternal(...) 验证并还原为 euint32，再用 FHE.add 等算子在密文域运算
/// - 每次更新密文后用 FHE.allowThis / FHE.allow 授权合约与调用者对返回句柄的解密
contract SignWall is SepoliaConfig {
    struct EntryMeta {
        address author;
        uint64 createdAt;
        bytes32 contentHash; // 明文留言的链下哈希（如 IPFS/Arweave 存证）
    }

    struct UserState {
        bool hasSigned; // 每个地址仅允许一次
    }

    // 留言主存：ID => 元数据
    mapping(bytes32 => EntryMeta) private _entries;
    // 地址状态
    mapping(address => UserState) private _users;

    // 统计信息（密文计数器，用于示例）
    euint32 private _encryptedCount; // 留言总数（密文）

    event Signed(bytes32 indexed entryId, address indexed author, bytes32 contentHash);

    /// @notice 用户签名一次，提交留言哈希，记录链上；并演示一次密文计数 +1
    /// @param entryId 客户端生成的唯一 ID（如 keccak256(author, contentHash, salt)）
    /// @param contentHash 明文留言的哈希（UTF-8 文本上链成本高，建议只存哈希）
    /// @param inputEuint32 前端加密的增量（通常为 1）
    /// @param inputProof FHE 输入证明
    function sign(
        bytes32 entryId,
        bytes32 contentHash,
        externalEuint32 inputEuint32,
        bytes calldata inputProof
    ) external {
        require(entryId != bytes32(0), "invalid id");
        require(contentHash != bytes32(0), "invalid hash");
        require(!_users[msg.sender].hasSigned, "already signed");
        require(_entries[entryId].author == address(0), "entry exists");

        _users[msg.sender].hasSigned = true;
        _entries[entryId] = EntryMeta({
            author: msg.sender,
            createdAt: uint64(block.timestamp),
            contentHash: contentHash
        });

        // FHE 计数 + value（通常为 +1）
        euint32 delta = FHE.fromExternal(inputEuint32, inputProof);
        _encryptedCount = FHE.add(_encryptedCount, delta);

        // 解密授权：合约自身 + 调用者
        FHE.allowThis(_encryptedCount);
        FHE.allow(_encryptedCount, msg.sender);

        emit Signed(entryId, msg.sender, contentHash);
    }

    /// @notice 读取密文的留言总数句柄（未初始化为 ZeroHash）
    function getEncryptedCount() external view returns (euint32) {
        return _encryptedCount;
    }

    /// @notice 读取某条留言的公开元数据
    function getEntry(bytes32 entryId) external view returns (address author, uint64 createdAt, bytes32 contentHash) {
        EntryMeta storage e = _entries[entryId];
        require(e.author != address(0), "not found");
        return (e.author, e.createdAt, e.contentHash);
    }

    /// @notice 查询地址是否已签名
    function hasSigned(address user) external view returns (bool) {
        return _users[user].hasSigned;
    }
}


