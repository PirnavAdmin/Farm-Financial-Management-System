-- MySQL dump 10.13  Distrib 8.0.46, for Win64 (x86_64)
--
-- Host: localhost    Database: agriman_db
-- ------------------------------------------------------
-- Server version	8.0.46

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Current Database: `agriman_db`
--

CREATE DATABASE /*!32312 IF NOT EXISTS*/ `agriman_db` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci */ /*!80016 DEFAULT ENCRYPTION='N' */;

USE `agriman_db`;

--
-- Table structure for table `__efmigrationshistory`
--

DROP TABLE IF EXISTS `__efmigrationshistory`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `__efmigrationshistory` (
  `MigrationId` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL,
  `ProductVersion` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL,
  PRIMARY KEY (`MigrationId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `__efmigrationshistory`
--

LOCK TABLES `__efmigrationshistory` WRITE;
/*!40000 ALTER TABLE `__efmigrationshistory` DISABLE KEYS */;
/*!40000 ALTER TABLE `__efmigrationshistory` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `__efmigrationshistory_farms`
--

DROP TABLE IF EXISTS `__efmigrationshistory_farms`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `__efmigrationshistory_farms` (
  `MigrationId` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL,
  `ProductVersion` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL,
  PRIMARY KEY (`MigrationId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `__efmigrationshistory_farms`
--

LOCK TABLES `__efmigrationshistory_farms` WRITE;
/*!40000 ALTER TABLE `__efmigrationshistory_farms` DISABLE KEYS */;
/*!40000 ALTER TABLE `__efmigrationshistory_farms` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `__efmigrationshistory_sales`
--

DROP TABLE IF EXISTS `__efmigrationshistory_sales`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `__efmigrationshistory_sales` (
  `MigrationId` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL,
  `ProductVersion` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL,
  PRIMARY KEY (`MigrationId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `__efmigrationshistory_sales`
--

LOCK TABLES `__efmigrationshistory_sales` WRITE;
/*!40000 ALTER TABLE `__efmigrationshistory_sales` DISABLE KEYS */;
INSERT INTO `__efmigrationshistory_sales` VALUES ('20261120042821_InitialMySqlSalesModule','8.0.11'),('20261208110621_AddSaleTenantAndOwnerColumns','8.0.11'),('20261210102337_AddMarketPricesTable','8.0.11');
/*!40000 ALTER TABLE `__efmigrationshistory_sales` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `audit_logs`
--

DROP TABLE IF EXISTS `audit_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `audit_logs` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `ActorUserId` int DEFAULT NULL,
  `ActorName` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Action` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
  `EntityType` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
  `EntityId` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Details` text COLLATE utf8mb4_unicode_ci,
  `IpAddress` varchar(60) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`Id`),
  KEY `fk_audit_logs_user` (`ActorUserId`),
  CONSTRAINT `fk_audit_logs_user` FOREIGN KEY (`ActorUserId`) REFERENCES `users` (`Id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=112 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `audit_logs`
--

LOCK TABLES `audit_logs` WRITE;
/*!40000 ALTER TABLE `audit_logs` DISABLE KEYS */;
INSERT INTO `audit_logs` VALUES (1,6,'Prathap G','Create','Buyer','BUY-006','BuyerName=laxmi traders','223.236.131.111','2026-11-25 04:32:44'),(2,6,'Prathap G','Update','Buyer','BUY-006','BuyerName=laxmi traders','223.236.131.111','2026-11-25 04:33:25'),(3,6,'Prathap G','Delete','Buyer','6','Deleted buyer record','223.236.131.111','2026-11-25 04:37:16'),(4,6,'Prathap G','Create','Sale','SAL-2026-002','NetAmount=287133, Buyer=Annapurna Rice Millers','::1','2026-11-25 06:58:14'),(5,6,'Prathap G','Create','Sale','SAL-2026-003','NetAmount=148339397, Buyer=Annapurna Rice Millers','::1','2026-11-25 07:02:08'),(6,NULL,'Administrator','CREATE','Product','1','Created product \'Verification Test Product\' (TEST-RETRY-001) in category \'Seeds\', Unit \'bag\', Initial Stock: 5','127.0.0.1','2026-12-01 07:15:24'),(7,NULL,'Administrator','CREATE','Product','2','Created product \'Verification Test Product 2\' (TEST-RETRY-002) in category \'Seeds\', Unit \'bag\', Initial Stock: 5','127.0.0.1','2026-12-01 07:17:33'),(8,6,'Prathap G','CREATE','Product','3','Created product \'paddyyyy\' (PRD-019) in category \'Seeds\', Unit \'bag\', Initial Stock: 0','171.61.236.195','2026-12-01 07:28:56'),(9,6,'Prathap G','CREATE','Product','4','Created product \'cotton\' (PRD-020) in category \'Consumables\', Unit \'kg\', Initial Stock: 0','171.61.236.195','2026-12-01 08:57:38'),(10,NULL,'Administrator','UPDATE','Product','4','Updated product \'cotton\' (PRD-020), Category: \'Consumables\', StandardCost: 100.00, ReorderLevel: 10.00, Active: True','127.0.0.1','2026-12-01 09:08:03'),(11,NULL,'Administrator','UPDATE','Product','4','Updated product \'cotton edited\' (PRD-020X), Category: \'Consumables\', StandardCost: 100.00, ReorderLevel: 10.00, Active: True','127.0.0.1','2026-12-01 09:17:52'),(12,NULL,'Administrator','UPDATE','Product','4','Updated product \'cotton\' (PRD-020), Category: \'Consumables\', StandardCost: 100.00, ReorderLevel: 10.00, Active: True','127.0.0.1','2026-12-01 09:17:52'),(13,6,'Prathap G','UPDATE','Product','4','Updated product \'cotton\' (PRD-020), Category: \'Consumables\', StandardCost: 1000, ReorderLevel: 10, Active: True','171.61.236.195','2026-12-01 09:27:12'),(14,6,'Prathap G','CREATE','FinancePayment','PAY-2026-0317','Payee=Jayakrishna Tamarana; Purpose=Labour Wages; TotalAmount=100000.00; Mode=Bank Transfer; Status=Completed','2401:4900:971f:c04:40b7:185e:ac1e:9a8f','2026-12-02 06:13:02'),(15,6,'Prathap G','CREATE','FinanceReceipt','REC-2026-0195','Payer=P. Satyanarayana; Purpose=Maize Sales Collection; FinalAmount=2000000.00; Mode=Bank Transfer; Status=Completed','2401:4900:971f:c04:40b7:185e:ac1e:9a8f','2026-12-02 06:13:49'),(20,6,'Prathap G','Create','Sale','SAL-2026-004','NetAmount=308.39, Buyer=N. Sambasiva Rao','::1','2026-12-03 10:26:57'),(27,NULL,'Administrator','CREATE','Product','5','Created product \'Urea 46% Nitrogen Fertilizer\' (PRD-021) in category \'Fertilizers\', Unit \'bag\', Initial Stock: 60','127.0.0.1','2026-12-04 09:07:40'),(28,NULL,'Administrator','CREATE','Product','6','Created product \'DAP 18-46-0 Complex Fertilizer\' (PRD-022) in category \'Fertilizers\', Unit \'bag\', Initial Stock: 18','127.0.0.1','2026-12-04 09:07:40'),(29,NULL,'Administrator','CREATE','Product','7','Created product \'Paddy Seeds (BPT 5204 Samba Mahsuri)\' (PRD-023) in category \'Seeds\', Unit \'kg\', Initial Stock: 150','127.0.0.1','2026-12-04 09:07:40'),(30,NULL,'Administrator','CREATE','Product','8','Created product \'Glyphosate 41% SL Herbicide\' (PRD-024) in category \'Pesticides\', Unit \'L\', Initial Stock: 8','127.0.0.1','2026-12-04 09:07:40'),(31,NULL,'Administrator','CREATE','Product','9','Created product \'Neem Oil Biopesticide 1500 PPM\' (PRD-025) in category \'Sprayer Chemicals\', Unit \'btl\', Initial Stock: 0','127.0.0.1','2026-12-04 09:07:40'),(32,NULL,'Administrator','CREATE','Product','10','Created product \'Knapsack Sprayer Brass Nozzle Set\' (PRD-026) in category \'Spare Parts\', Unit \'nos\', Initial Stock: 30','127.0.0.1','2026-12-04 09:07:41'),(33,NULL,'Administrator','CREATE','Product','11','Created product \'Temp Verify Inactive Product\' (PRD-027) in category \'Seeds\', Unit \'kg\', Initial Stock: 0','127.0.0.1','2026-12-04 09:07:46'),(34,NULL,'Administrator','DELETE','Product','11','Permanently deleted unused product \'Temp Verify Inactive Product\' (PRD-027)','127.0.0.1','2026-12-04 09:07:50'),(35,NULL,'Administrator','StockOut','Inventory','SOUT-2026-001','Issued 25 of \'Urea 46% Nitrogen Fertilizer\' from \'Main Warehouse\'. Previous: 100.00, Remaining: 75.00',NULL,'2026-12-04 09:08:03'),(36,NULL,'Administrator','StockOut','Inventory','SOUT-2026-002','Issued 40 of \'Paddy Seeds (BPT 5204 Samba Mahsuri)\' from \'Central Warehouse\'. Previous: 230.00, Remaining: 190.00',NULL,'2026-12-04 09:08:03'),(37,NULL,'Administrator','StockTransfer','Inventory','STR-2026-001','Transferred 15 of \'Urea 46% Nitrogen Fertilizer\' from \'Main Warehouse\' to \'North Field Storage Godown\'',NULL,'2026-12-04 09:08:05'),(38,NULL,'Administrator','StockTransfer','Inventory','STR-2026-002','Transferred 30 of \'Paddy Seeds (BPT 5204 Samba Mahsuri)\' from \'Central Warehouse\' to \'South Orchard Shed\'',NULL,'2026-12-04 09:08:06'),(39,NULL,'Prathap (Farm Manager)','StockAdjustment','Inventory','ADJ-2026-0001','Adjusted \'DAP 18-46-0 Complex Fertilizer\' at \'Main Warehouse\' from 18.00 to 16 (Decrease, diff: -2.00)',NULL,'2026-12-04 09:08:07'),(40,NULL,'Warehouse Supervisor','StockAdjustment','Inventory','ADJ-2026-0002','Adjusted \'Knapsack Sprayer Brass Nozzle Set\' at \'North Field Storage Godown\' from 30.00 to 47 (Increase, diff: 17.00)',NULL,'2026-12-04 09:08:07'),(41,6,'Prathap G','Create','Sale','SAL-2026-005','NetAmount=8500, Buyer=P. Satyanarayana','110.235.236.94','2026-12-04 10:54:55'),(42,6,'Prathap G','Delete','Sale','5','Deleted sale and linked items/payments','110.235.236.94','2026-12-04 10:55:51'),(43,6,'Prathap G','CREATE','User','8','Created user Sec Test Viewer (secviewer_112721@agriman.in, USR-005).','127.0.0.1','2026-12-04 11:27:23'),(44,6,'Prathap G','DELETE','User','8','Soft-deleted user Sec Test Viewer (secviewer_112721@agriman.in).','127.0.0.1','2026-12-04 11:27:24'),(45,6,'Prathap G','UPDATE','Company','1','Updated company settings for \'AGRIMAN Farms Pvt Ltd\'.','127.0.0.1','2026-12-04 11:27:31'),(46,6,'Prathap G','UPDATE','Company','1','Updated company settings for \'AGRIMAN Farms Pvt Ltd\'.','127.0.0.1','2026-12-04 11:27:31'),(47,6,'Prathap G','CREATE','IncomeTransaction','1','Created income INC-20261210-0001 net ₹7,800.00 (Partially Paid)','2401:4900:97e0:983f:e595:39a9:1642:cb62','2026-12-10 15:00:30'),(48,6,'Prathap G','CREATE','ExpenseTransaction','1','Created expense EXP-2026-0097 of ₹8,345.00 (Pending)','2401:4900:97e0:983f:e595:39a9:1642:cb62','2026-12-10 15:09:06'),(49,6,'Prathap G','WITHDRAWAL','CashAccount','1','Expense Disbursement ₹5,000.00 (CSH-20261210-0002-21066D), new balance ₹33,500.00','2401:4900:97e0:983f:e595:39a9:1642:cb62','2026-12-10 15:31:56'),(50,6,'Prathap G','UPDATE','ExpenseTransaction','1','Updated expense EXP-2026-0097 of ₹8,345.00 (Partially Paid)','2401:4900:97e0:983f:e595:39a9:1642:cb62','2026-12-10 15:31:56'),(51,6,'Prathap G','CREATE','IncomeCategory','8','Created income category 001 (Jayakrishna)','2401:4900:97e0:983f:e595:39a9:1642:cb62','2026-12-10 15:49:14'),(52,6,'Prathap G','CREATE','IncomeTransaction','2','Created income INC-20261210-0002 net ₹7,999,700.00 (Partially Paid)','2401:4900:97e0:983f:e595:39a9:1642:cb62','2026-12-10 16:07:48'),(53,6,'Prathap G','Create','SalesPayment','SPAY-2026-002','SalesNo=SAL-2026-003, Amount=10000, Mode=UPI','2409:40f0:100:7145:39fa:124b:bb16:f6e5','2026-12-11 03:54:17'),(54,6,'Prathap G','CREATE','IncomeTransaction','3','Created income INC-20261215-0001 net ₹2,399.00 (Overdue)','2401:4900:9771:8cdf:a00a:3975:ce3e:aeb5','2026-12-15 04:38:06'),(55,6,'Prathap G','DEPOSIT','CashAccount','1','Income Collection ₹15,250.00 (CSH-20261215-0003-9CA3BB), new balance ₹48,750.00','122.164.238.123','2026-12-15 05:53:19'),(56,6,'Prathap G','CREATE','IncomeTransaction','4','Created income INC-20261215-0002 net ₹30,500.00 (Partially Paid)','122.164.238.123','2026-12-15 05:53:19'),(57,6,'Prathap G','WITHDRAWAL','CashAccount','1','Expense Disbursement ₹4,000.00 (CSH-20261215-0004-FF3D92), new balance ₹44,750.00','122.164.238.123','2026-12-15 06:07:55'),(58,6,'Prathap G','CREATE','ExpenseTransaction','2','Created expense EXP-2026-0098 of ₹12,929.98 (Partially Paid)','122.164.238.123','2026-12-15 06:07:55'),(59,6,'Prathap G','UpdateReceivable','Sale','SAL-2026-002','AmountReceived=0','122.164.238.123','2026-12-15 06:27:32'),(60,6,'Prathap G','CREATE','Product','12','Created product \'coconet seeds\' (PRD-027) in category \'Seeds\', Unit \'bag\', Initial Stock: 0','183.82.2.138','2026-12-15 06:30:47'),(61,6,'Prathap G','DELETE','Product','3','Deactivated/Soft-deleted product \'paddyyyy\' (PRD-019)','183.82.2.138','2026-12-15 06:32:26'),(62,6,'Prathap G','DELETE','Product','3','Permanently deleted unused product \'paddyyyy\' (PRD-019)','183.82.2.138','2026-12-15 06:32:31'),(63,6,'Prathap G','DELETE','Product','4','Deactivated/Soft-deleted product \'cotton\' (PRD-020)','183.82.2.138','2026-12-15 06:32:35'),(64,6,'Prathap G','DELETE','Product','4','Permanently deleted unused product \'cotton\' (PRD-020)','183.82.2.138','2026-12-15 06:32:41'),(65,6,'Prathap G','DELETE','Product','5','Deactivated/Soft-deleted product \'Urea 46% Nitrogen Fertilizer\' (PRD-021)','183.82.2.138','2026-12-15 06:32:45'),(66,6,'Prathap G','DELETE','Product','5','Deactivated/Soft-deleted product \'Urea 46% Nitrogen Fertilizer\' (PRD-021)','183.82.2.138','2026-12-15 06:32:50'),(67,6,'Prathap G','DELETE','Product','5','Deactivated/Soft-deleted product \'Urea 46% Nitrogen Fertilizer\' (PRD-021)','183.82.2.138','2026-12-15 06:32:55'),(68,6,'Prathap G','DELETE','Product','12','Deactivated/Soft-deleted product \'coconet seeds\' (PRD-027)','183.82.2.138','2026-12-15 06:33:01'),(69,6,'Prathap G','DELETE','Product','5','Deactivated/Soft-deleted product \'Urea 46% Nitrogen Fertilizer\' (PRD-021)','183.82.2.138','2026-12-15 06:33:05'),(70,6,'Prathap G','DELETE','Product','5','Deactivated/Soft-deleted product \'Urea 46% Nitrogen Fertilizer\' (PRD-021)','183.82.2.138','2026-12-15 06:33:09'),(71,6,'Prathap G','DELETE','Product','5','Deactivated/Soft-deleted product \'Urea 46% Nitrogen Fertilizer\' (PRD-021)','183.82.2.138','2026-12-15 06:33:19'),(72,6,'Prathap G','DELETE','Product','5','Deactivated/Soft-deleted product \'Urea 46% Nitrogen Fertilizer\' (PRD-021)','183.82.2.138','2026-12-15 06:33:31'),(73,6,'Prathap G','DELETE','Product','5','Deactivated/Soft-deleted product \'Urea 46% Nitrogen Fertilizer\' (PRD-021)','183.82.2.138','2026-12-15 06:33:35'),(74,6,'Prathap G','UPDATE','Product','5','Updated product \'Urea 46% Nitrogen Fertilizer\' (PRD-021), Category: \'Fertilizers\', StandardCost: 270, ReorderLevel: 40, Active: True','183.82.2.138','2026-12-15 06:33:52'),(75,6,'Prathap G','DELETE','Product','5','Deactivated/Soft-deleted product \'Urea 46% Nitrogen Fertilizer\' (PRD-021)','183.82.2.138','2026-12-15 06:33:56'),(76,6,'Prathap G','DELETE','Product','6','Deactivated/Soft-deleted product \'DAP 18-46-0 Complex Fertilizer\' (PRD-022)','183.82.2.138','2026-12-15 06:34:03'),(77,6,'Prathap G','UPDATE','Product','12','Updated product \'coconet seeds\' (PRD-027), Category: \'Seeds\', StandardCost: 1000, ReorderLevel: 10, Active: True','183.82.2.138','2026-12-15 06:34:16'),(78,6,'Prathap G','StockTransfer','Inventory','STR-2026-003','Transferred 10 of \'Knapsack Sprayer Brass Nozzle Set\' from \'Main Warehouse\' to \'North Field Storage Godown\'',NULL,'2026-12-15 06:42:40'),(79,6,'Prathap G','StockTransfer','Inventory','STR-2026-004','Transferred 10 of \'Glyphosate 41% SL Herbicide\' from \'Main Warehouse\' to \'Lake Farm Depot\'',NULL,'2026-12-15 06:43:13'),(80,6,'Prathap G','StockTransfer','Inventory','STR-2026-005','Transferred 100 of \'Paddy Seeds (BPT 5204 Samba Mahsuri)\' from \'Central Warehouse\' to \'Lake Farm Depot\'',NULL,'2026-12-15 06:44:24'),(81,6,'Prathap G','Create','Buyer','BUY-006','BuyerName=sriram','183.82.2.138','2026-12-15 06:51:18'),(82,6,'Prathap G','Create','Sale','SAL-2026-005','NetAmount=174000, Buyer=sriram','183.82.2.138','2026-12-15 06:56:47'),(83,6,'Prathap G','StockIn','Inventory','SIN-2026-001','Received 20 of \'Knapsack Sprayer Brass Nozzle Set\' into \'North Field Storage Godown\'. TransactionNo: SIN-2026-001',NULL,'2026-12-15 06:57:12'),(84,6,'Prathap G','StockIn','Inventory','SIN-2026-002','Received 100 of \'Knapsack Sprayer Brass Nozzle Set\' into \'North Field Storage Godown\'. TransactionNo: SIN-2026-002',NULL,'2026-12-15 06:57:54'),(85,6,'Prathap G','UpdateReceivable','Sale','SAL-2026-005','AmountReceived=173996','183.82.2.138','2026-12-15 06:59:13'),(86,6,'Prathap G','UpdateReceivable','Sale','SAL-2026-004','AmountReceived=308.399','183.82.2.138','2026-12-15 07:00:36'),(87,6,'Prathap G','StockOut','Inventory','SOUT-2026-003','Issued 100 of \'Knapsack Sprayer Brass Nozzle Set\' from \'North Field Storage Godown\'. Previous: 177.00, Remaining: 77.00',NULL,'2026-12-15 07:01:34'),(88,6,'Prathap G','UpdateReceivable','Sale','SAL-2026-005','AmountReceived=174000','183.82.2.138','2026-12-15 07:03:55'),(89,6,'Prathap G','CREATE','IncomeCategory','9','Created income category INC-CAT-009 (coconut)','183.82.2.138','2026-12-15 07:08:03'),(90,6,'Prathap G','CREATE','IncomeTransaction','5','Created income INC-20261215-0003 net ₹10,000.00 (Pending)','183.82.2.138','2026-12-15 07:15:31'),(91,6,'Prathap G','DELETE','IncomeTransaction','2','Archived (soft-deleted) income INC-20261210-0002','183.82.2.138','2026-12-15 07:15:47'),(92,6,'Prathap G','WITHDRAWAL','CashAccount','1','Income Reversal ₹15,250.00 (CSH-20261215-0005-241A02), new balance ₹29,500.00','183.82.2.138','2026-12-15 07:16:04'),(93,6,'Prathap G','DELETE','IncomeTransaction','4','Archived (soft-deleted) income INC-20261215-0002','183.82.2.138','2026-12-15 07:16:04'),(94,6,'Prathap G','DELETE','IncomeTransaction','1','Archived (soft-deleted) income INC-20261210-0001','183.82.2.138','2026-12-15 07:16:10'),(95,6,'Prathap G','DELETE','IncomeTransaction','3','Archived (soft-deleted) income INC-20261215-0001','183.82.2.138','2026-12-15 07:16:18'),(96,6,'Prathap G','CREATE','ExpenseCategory','21','Created expense category 001 (seeds123)','183.82.2.138','2026-12-15 07:18:46'),(97,6,'Prathap G','CREATE','ExpenseTransaction','3','Created expense EXP-2026-0099 of ₹1,923.80 (Pending)','183.82.2.138','2026-12-15 07:20:47'),(98,6,'Prathap G','UPDATE','ExpenseTransaction','3','Updated expense EXP-2026-0099 of ₹1,923.80 (Pending)','183.82.2.138','2026-12-15 07:21:16'),(99,NULL,'Administrator','StockIn','Inventory','SIN-2026-003','Received 20 of \'coconet seeds\' into \'Temp Test Godown\'. TransactionNo: SIN-2026-003',NULL,'2026-12-15 09:01:43'),(100,NULL,'Administrator','UpdateStockIn','Inventory','SIN-2026-003','Updated Stock In #35 to 35 of \'coconet seeds\' at \'Temp Test Godown\'. New balance: 35.00',NULL,'2026-12-15 09:01:43'),(101,NULL,'Administrator','StockOut','Inventory','SOUT-2026-004','Issued 10 of \'coconet seeds\' from \'Temp Test Godown\'. Previous: 35.00, Remaining: 25.00',NULL,'2026-12-15 09:01:43'),(102,NULL,'Administrator','UpdateStockOut','Inventory','SOUT-2026-004','Updated Stock Out #36 to 15 of \'coconet seeds\' from \'Temp Test Godown\'. Remaining: 20.00',NULL,'2026-12-15 09:01:43'),(103,NULL,'Administrator','StockTransfer','Inventory','STR-2026-006','Transferred 5 of \'coconet seeds\' from \'Temp Test Godown\' to \'Temp Dest Shed\'',NULL,'2026-12-15 09:01:43'),(104,NULL,'Administrator','UpdateStockTransfer','Inventory','STR-2026-006','Updated Transfer #37 to 8 of \'coconet seeds\' from \'Temp Test Godown\' to \'Temp Dest Shed\'.',NULL,'2026-12-15 09:01:44'),(105,NULL,'Administrator','DeleteTransferOut','Inventory','STR-2026-006-OUT','Deleted TransferOut transaction #37 for \'coconet seeds\' and reversed inventory balance.',NULL,'2026-12-15 09:01:44'),(106,NULL,'Administrator','DeleteStockOut','Inventory','SOUT-2026-004','Deleted StockOut transaction #36 for \'coconet seeds\' and reversed inventory balance.',NULL,'2026-12-15 09:01:44'),(107,NULL,'Administrator','DeleteStockIn','Inventory','SIN-2026-003','Deleted StockIn transaction #35 for \'coconet seeds\' and reversed inventory balance.',NULL,'2026-12-15 09:01:44'),(108,NULL,'Administrator','StockIn','Inventory','SIN-2026-003','Received 50 of \'coconet seeds\' into \'Temp Test Godown\'. TransactionNo: SIN-2026-003',NULL,'2026-12-15 09:01:44'),(109,NULL,'Administrator','DeleteStockIn','Inventory','SIN-2026-003','Deleted StockIn transaction #39 for \'coconet seeds\' and reversed inventory balance.',NULL,'2026-12-15 09:01:44'),(110,6,'Prathap G','Delete','SalesPayment','2','Deleted sales payment voucher','122.164.238.123','2026-12-15 09:03:49'),(111,6,'Prathap G','Delete','SalesPayment','3','Deleted sales payment voucher','122.164.238.123','2026-12-15 09:22:38');
/*!40000 ALTER TABLE `audit_logs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `bank_account_transactions`
--

DROP TABLE IF EXISTS `bank_account_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `bank_account_transactions` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `TransactionNo` varchar(50) NOT NULL,
  `AccountKind` varchar(20) NOT NULL DEFAULT 'Bank',
  `BankAccountId` int DEFAULT NULL,
  `CashAccountId` int DEFAULT NULL,
  `AccountName` varchar(150) NOT NULL DEFAULT '',
  `AccountNumber` varchar(100) NOT NULL DEFAULT '',
  `TransactionDate` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `TransactionType` varchar(60) NOT NULL,
  `Category` varchar(100) NOT NULL DEFAULT 'General',
  `Mode` varchar(60) NOT NULL DEFAULT '',
  `Description` varchar(300) NOT NULL DEFAULT '',
  `ReferenceNo` varchar(100) DEFAULT NULL,
  `LinkedRef` varchar(100) DEFAULT NULL,
  `Credit` decimal(18,2) NOT NULL DEFAULT '0.00',
  `Debit` decimal(18,2) NOT NULL DEFAULT '0.00',
  `RunningBalance` decimal(18,2) NOT NULL DEFAULT '0.00',
  `Status` varchar(30) NOT NULL DEFAULT 'Completed',
  `Reconciled` tinyint(1) NOT NULL DEFAULT '0',
  `ReconciledDate` datetime DEFAULT NULL,
  `Remarks` varchar(500) DEFAULT NULL,
  `IdempotencyKey` varchar(120) DEFAULT NULL,
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `UpdatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`Id`),
  UNIQUE KEY `UX_bank_account_transactions_TransactionNo` (`TransactionNo`),
  UNIQUE KEY `UX_bank_account_transactions_IdempotencyKey` (`IdempotencyKey`),
  KEY `IX_bat_BankAccountId` (`BankAccountId`),
  KEY `IX_bat_CashAccountId` (`CashAccountId`),
  KEY `IX_bat_TransactionDate` (`TransactionDate`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `bank_account_transactions`
--

LOCK TABLES `bank_account_transactions` WRITE;
/*!40000 ALTER TABLE `bank_account_transactions` DISABLE KEYS */;
INSERT INTO `bank_account_transactions` VALUES (1,'BNK-20261209-004-001-5B2E','Bank',4,NULL,'HDFC Bank - keshaboina ashish yadav','50100426475476','2026-12-09 00:00:00','Opening Balance','Bank Account','Opening','Opening balance for HDFC Bank - keshaboina ashish yadav',NULL,NULL,1000.00,0.00,1000.00,'Completed',1,'2026-12-09 06:53:09',NULL,NULL,'2026-12-09 06:53:09',NULL),(2,'CSH-20261210-0002-21066D','Cash',NULL,1,'Farm Cash','CASH-001','2026-12-10 00:00:00','Expense Disbursement','Fertilizers','Cash','Expense EXP-2026-0097: fertilizers','CSH-20261210-0002-21066D','EXP-2026-0097',0.00,5000.00,33500.00,'Completed',0,NULL,NULL,'EXP-UPD-NEW-EXP-2026-0097-V2','2026-12-10 15:31:55',NULL),(3,'CSH-20261215-0003-9CA3BB','Cash',NULL,1,'Farm Cash','CASH-001','2026-12-15 00:00:00','Income Collection','Farm Income','Cash','Income INC-20261215-0002 from Kisan Export & Trading Co','CSH-20261215-0003-9CA3BB','INC-20261215-0002',15250.00,0.00,48750.00,'Completed',0,NULL,'[Meta: Season=Zaid (Summer); Terms=Immediate / Cash on Delivery; Due=2026-12-16; Rcvd=15250; Pend=15250; Src=Harvest Crop Sales]','INC-CREATE-INC-20261215-0002','2026-12-15 05:53:19',NULL),(4,'CSH-20261215-0004-FF3D92','Cash',NULL,1,'Farm Cash','CASH-001','2026-12-15 00:00:00','Expense Disbursement','Machinery','Cash','Expense EXP-2026-0098: expense','CSH-20261215-0004-FF3D92','EXP-2026-0098',0.00,4000.00,44750.00,'Completed',0,NULL,'[Subcategory: dap] [Meta: Season=Rabi (Winter) | InvDate=2026-12-15 | Bank=Farm Cash | Mode=rate | Qty=200 | Rate=60 | Disc=1000 | Tax=13 | Other=499.98]','EXP-CREATE-EXP-2026-0098','2026-12-15 06:07:55',NULL),(5,'CSH-20261215-0005-241A02','Cash',NULL,1,'Farm Cash','CASH-001','2026-12-15 07:16:04','Income Reversal','Farm Income','Reversal','Reversal for archived Income INC-20261215-0002','CSH-20261215-0005-241A02','INC-20261215-0002',0.00,15250.00,29500.00,'Completed',0,NULL,NULL,'INC-DEL-INC-20261215-0002-V2','2026-12-15 07:16:04',NULL),(6,'BNK-20261215-005-001-3DB8','Bank',5,NULL,'District Cooperative Central Bank (DCCB) - prathap','12212212212','2026-12-15 00:00:00','Opening Balance','Bank Account','Opening','Opening balance for District Cooperative Central Bank (DCCB) - prathap',NULL,NULL,10000.00,0.00,10000.00,'Completed',1,'2026-12-15 07:27:57',NULL,NULL,'2026-12-15 07:27:57',NULL);
/*!40000 ALTER TABLE `bank_account_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `bank_accounts`
--

DROP TABLE IF EXISTS `bank_accounts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `bank_accounts` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `FarmerId` int DEFAULT NULL,
  `AccountHolderName` varchar(150) NOT NULL DEFAULT '',
  `BankName` varchar(150) NOT NULL,
  `AccountName` varchar(150) NOT NULL,
  `AccountNumber` varchar(100) NOT NULL,
  `Ifsc` varchar(50) NOT NULL DEFAULT '',
  `Branch` varchar(150) NOT NULL DEFAULT '',
  `BranchAddress` varchar(300) NOT NULL DEFAULT '',
  `AccountType` varchar(60) NOT NULL DEFAULT 'Current',
  `OpeningBalance` decimal(18,2) NOT NULL DEFAULT '0.00',
  `OpeningBalanceDate` datetime DEFAULT NULL,
  `CurrentBalance` decimal(18,2) NOT NULL DEFAULT '0.00',
  `MinimumBalance` decimal(18,2) NOT NULL DEFAULT '0.00',
  `Status` varchar(30) NOT NULL DEFAULT 'Active',
  `Remarks` varchar(500) NOT NULL DEFAULT '',
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `UpdatedAt` datetime DEFAULT NULL,
  `OwnerUserId` int DEFAULT NULL,
  `TenantId` varchar(64) DEFAULT NULL,
  `RowVersion` int NOT NULL DEFAULT '1',
  PRIMARY KEY (`Id`),
  UNIQUE KEY `UX_bank_accounts_AccountNumber` (`AccountNumber`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `bank_accounts`
--

LOCK TABLES `bank_accounts` WRITE;
/*!40000 ALTER TABLE `bank_accounts` DISABLE KEYS */;
INSERT INTO `bank_accounts` VALUES (1,NULL,'','HDFC Bank','AGRIMAN Farm Account','50200084821','HDFC0001042','Vijayawada','','Current',200000.00,NULL,2582450.00,0.00,'Active','','2026-11-24 09:00:57','2026-12-02 06:13:49',NULL,NULL,1),(2,NULL,'','State Bank of India','Kisan Credit Account','31980029141','SBIN0004128','Guntur','','Current',150000.00,NULL,312000.00,0.00,'Active','','2026-11-24 09:00:57',NULL,NULL,NULL,1),(3,NULL,'','Cash Account','Farm Cash','CASH-001','','Main Farm Office','','Cash',25000.00,NULL,38500.00,0.00,'Active','','2026-11-24 09:00:57',NULL,NULL,NULL,1),(4,NULL,'prathap','HDFC Bank','keshaboina ashish yadav','50100426475476','HDFC0001042','khairtabad','','Agricultural Business Account',1000.00,'2026-12-09 00:00:00',1000.00,0.00,'Active','','2026-12-09 06:53:08',NULL,6,NULL,1),(5,4,'Pratap','District Cooperative Central Bank (DCCB)','prathap','12212212212','DSCC0098999','Main Branch','','Savings Account',10000.00,'2026-12-15 00:00:00',10000.00,0.00,'Active','','2026-12-15 07:27:57',NULL,6,NULL,1);
/*!40000 ALTER TABLE `bank_accounts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `bank_reconciliations`
--

DROP TABLE IF EXISTS `bank_reconciliations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `bank_reconciliations` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `BankAccountId` int NOT NULL,
  `AccountNumber` varchar(100) NOT NULL,
  `StatementDate` datetime(6) NOT NULL,
  `StatementOpeningBalance` decimal(18,2) NOT NULL DEFAULT '0.00',
  `StatementClosingBalance` decimal(18,2) NOT NULL DEFAULT '0.00',
  `SystemBalance` decimal(18,2) NOT NULL DEFAULT '0.00',
  `DifferenceAmount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `MatchedCount` int NOT NULL DEFAULT '0',
  `UnmatchedCount` int NOT NULL DEFAULT '0',
  `Status` varchar(40) NOT NULL DEFAULT 'Reconciled',
  `Notes` varchar(500) DEFAULT NULL,
  `CreatedAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `UpdatedAt` datetime(6) DEFAULT NULL,
  PRIMARY KEY (`Id`),
  KEY `IX_bank_reconciliations_BankAccountId` (`BankAccountId`),
  KEY `IX_bank_reconciliations_StatementDate` (`StatementDate`),
  KEY `IX_bank_reconciliations_Status` (`Status`),
  CONSTRAINT `FK_bank_reconciliations_bank_accounts_BankAccountId` FOREIGN KEY (`BankAccountId`) REFERENCES `bank_accounts` (`Id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `bank_reconciliations`
--

LOCK TABLES `bank_reconciliations` WRITE;
/*!40000 ALTER TABLE `bank_reconciliations` DISABLE KEYS */;
/*!40000 ALTER TABLE `bank_reconciliations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `buyers`
--

DROP TABLE IF EXISTS `buyers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `buyers` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `BuyerCode` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `BuyerName` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Mobile` varchar(15) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Address` text COLLATE utf8mb4_unicode_ci,
  `BusinessName` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Gstin` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `OpeningBalance` decimal(12,2) NOT NULL DEFAULT '0.00',
  `Status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Active',
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `UpdatedAt` datetime(6) DEFAULT NULL,
  `OwnerUserId` int DEFAULT NULL,
  `TenantId` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`Id`),
  UNIQUE KEY `BuyerCode` (`BuyerCode`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `buyers`
--

LOCK TABLES `buyers` WRITE;
/*!40000 ALTER TABLE `buyers` DISABLE KEYS */;
INSERT INTO `buyers` VALUES (1,'BUY-001','Sri Lakshmi Traders','9876543210','Main Market Yard, Vijayawada, Andhra Pradesh','Sri Lakshmi Agri Traders','37ABCDE1234F1Z5',25000.00,'Active','2026-10-15 09:00:00',NULL,NULL,NULL),(2,'BUY-002','Dairy Cooperative Society','9876512340','Milk Chilling Centre, Guntur, Andhra Pradesh','Guntur Milk Producers Union','37FGHIJ5678K1Z2',0.00,'Active','2026-10-16 10:30:00',NULL,NULL,NULL),(3,'BUY-003','Hyderabad Wholesale Mandi','9849011223','Bowenpally Market Yard, Secunderabad, Telangana','Telangana Agro Mandi Pvt Ltd','36AAACT9876Q1Z9',15000.00,'Active','2026-10-18 11:15:00',NULL,NULL,NULL),(4,'BUY-004','Kisan Export & Trading Co','9988776655','APMC Market Complex, Kurnool, Andhra Pradesh','Kisan Export Commercial Ventures','37KLMNO4321P1Z4',0.00,'Active','2026-10-20 14:00:00',NULL,NULL,NULL),(5,'BUY-005','Annapurna Rice Millers','9848022334','Industrial Estate, Miryalaguda, Telangana','Annapurna Grain Processors Ltd','36PQRS7890R1Z8',50000.00,'Active','2026-10-22 16:45:00',NULL,NULL,NULL),(7,'BUY-006','sriram','12345678','qsdfgdsfgvhbjjdfgh','paparao company','12345678903456',0.00,'Active','2026-12-15 06:51:18',NULL,NULL,NULL);
/*!40000 ALTER TABLE `buyers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `cash_accounts`
--

DROP TABLE IF EXISTS `cash_accounts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `cash_accounts` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `AccountCode` varchar(50) NOT NULL,
  `AccountName` varchar(150) NOT NULL,
  `Location` varchar(150) NOT NULL DEFAULT 'Main Farm Office',
  `Custodian` varchar(120) DEFAULT NULL,
  `OpeningBalance` decimal(18,2) NOT NULL DEFAULT '0.00',
  `CurrentBalance` decimal(18,2) NOT NULL DEFAULT '0.00',
  `Status` varchar(30) NOT NULL DEFAULT 'Active',
  `Remarks` varchar(500) DEFAULT NULL,
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `UpdatedAt` datetime DEFAULT NULL,
  `FarmerId` int DEFAULT NULL,
  `OwnerUserId` int DEFAULT NULL,
  `TenantId` varchar(64) DEFAULT NULL,
  `RowVersion` int NOT NULL DEFAULT '1',
  PRIMARY KEY (`Id`),
  UNIQUE KEY `UX_cash_accounts_AccountCode` (`AccountCode`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `cash_accounts`
--

LOCK TABLES `cash_accounts` WRITE;
/*!40000 ALTER TABLE `cash_accounts` DISABLE KEYS */;
INSERT INTO `cash_accounts` VALUES (1,'CASH-001','Farm Cash','Main Farm Office','Farm Manager',25000.00,29500.00,'Active','Primary petty cash account for field labour wages and local purchases','2026-12-07 04:16:07','2026-12-15 07:16:04',NULL,NULL,NULL,5);
/*!40000 ALTER TABLE `cash_accounts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `company_settings`
--

DROP TABLE IF EXISTS `company_settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `company_settings` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `CompanyName` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'AGRIMAN Farms Pvt Ltd',
  `Email` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT 'contact@agriman.in',
  `Phone` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT '+91 98765 00000',
  `Address` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT 'Plot 42, Green Agro Tech Park, Farm City',
  `City` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT 'Hyderabad',
  `Country` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT 'India',
  `PostalCode` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT '500081',
  `TaxNumber` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT 'GSTIN36AABCA1234F1Z5',
  `Currency` varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'INR',
  `Timezone` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Asia/Kolkata',
  `Website` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT 'https://agriman.in',
  `UpdatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `BusinessType` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT 'Agriculture',
  `Village` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `State` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `FinancialYear` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '2026-2027',
  `SingletonKey` int NOT NULL DEFAULT '1',
  PRIMARY KEY (`Id`),
  UNIQUE KEY `IX_company_settings_SingletonKey` (`SingletonKey`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `company_settings`
--

LOCK TABLES `company_settings` WRITE;
/*!40000 ALTER TABLE `company_settings` DISABLE KEYS */;
INSERT INTO `company_settings` VALUES (1,'AGRIMAN Farms Pvt Ltd','contact@agriman.in','+91 98765 00000','Plot 42, Green Agro Tech Park','Hyderabad','India','500081','GSTIN36AABCA1234F1Z5','INR','Asia/Kolkata','https://agriman.in','2026-12-04 11:27:31','Agriculture','Kothapally','Telangana','2026-2027',1);
/*!40000 ALTER TABLE `company_settings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `crop_activities`
--

DROP TABLE IF EXISTS `crop_activities`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `crop_activities` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `ActivityCode` varchar(50) NOT NULL,
  `FarmId` int DEFAULT NULL,
  `Farm` varchar(150) NOT NULL,
  `CropId` int DEFAULT NULL,
  `Crop` varchar(150) NOT NULL,
  `SeasonId` int DEFAULT NULL,
  `Season` varchar(100) NOT NULL,
  `ActivityType` varchar(100) NOT NULL,
  `ActivityDate` datetime NOT NULL,
  `LabourWorkers` varchar(150) DEFAULT NULL,
  `Machinery` varchar(150) DEFAULT NULL,
  `MaterialsUsed` varchar(300) DEFAULT NULL,
  `TotalCost` decimal(18,2) NOT NULL DEFAULT '0.00',
  `Status` varchar(50) NOT NULL DEFAULT 'Completed',
  `Supervisor` varchar(150) DEFAULT NULL,
  `Notes` varchar(500) DEFAULT NULL,
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `ProductId` int DEFAULT NULL,
  `MaterialQuantity` decimal(18,2) DEFAULT NULL,
  `StorageLocation` varchar(100) DEFAULT NULL,
  `StockTransactionNo` varchar(100) DEFAULT NULL,
  PRIMARY KEY (`Id`),
  KEY `IX_crop_activities_ActivityCode` (`ActivityCode`)
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `crop_activities`
--

LOCK TABLES `crop_activities` WRITE;
/*!40000 ALTER TABLE `crop_activities` DISABLE KEYS */;
INSERT INTO `crop_activities` VALUES (1,'ACT-2025-01',NULL,'Farm 1 (South Block)',NULL,'Cotton',NULL,'Kharif 2025-26','Land Preparation','2026-07-07 00:00:00','4 Labourers','Mahindra 575 DI Tractor','Farmyard Manure (4 Trolleys)',8500.00,'Completed','Niranjan Reddy','Deep summer ploughing and secondary rotavator levelling.','2026-11-24 09:00:58',NULL,NULL,NULL,NULL),(2,'ACT-2025-02',NULL,'Farm 1 (South Block)',NULL,'Cotton',NULL,'Kharif 2025-26','Sowing / Planting','2026-07-27 09:00:58','6 Labourers','Pneumatic Seed Planter','BT Cotton-2 Hybrid Seed Packets (10 Pkts)',12400.00,'Completed','Niranjan Reddy','Dibbling method with 90cm x 60cm plant spacing.','2026-11-24 09:00:58',NULL,NULL,NULL,NULL),(3,'ACT-2025-03',NULL,'Farm 2 (Canal Belt)',NULL,'Paddy (Rice)',NULL,'Kharif 2025-26','Nursery Raising & Sowing','2026-08-01 09:00:58','5 Labourers','Mini Tiller','BPT 5204 Treated Foundation Seeds (50 Kg)',7800.00,'Completed','K. Ramarao','Raised wet nursery bed with organic bio-fertilizer slurry.','2026-11-24 09:00:58',NULL,NULL,NULL,NULL),(4,'ACT-2025-04',NULL,'Farm 2 (Canal Belt)',NULL,'Paddy (Rice)',NULL,'Kharif 2025-26','Sowing / Planting','2026-11-25 00:00:00','2 Women Labourers','Manual Transplantation','Zinc Sulphate & DAP Starter Dose (100 Kg)',15200.00,'Completed','K. Ramarao','Line planting of 22-day old paddy seedlings.','2026-11-24 09:00:58',NULL,NULL,NULL,NULL),(5,'ACT-2025-05',NULL,'Sunrise Farms (East Block)',NULL,'Chilli',NULL,'Kharif 2025-26','Land Preparation','2026-11-25 00:00:00','4 labourers','Bed Maker & Mulch Layer','Silver-Black UV Mulch Film & Inline Drip Laterals',28000.00,'Completed','V. Krishna Murthy','Raised beds with 30 micron plastic mulch and dual drippers.','2026-11-24 09:00:58',NULL,NULL,NULL,NULL),(6,'ACT-2026-06',NULL,'Farm 1 (South Block)',NULL,'Cotton',NULL,'Kharif 2025-26','Fertilization (Top Dressing)','2026-12-16 00:00:00','5','tractor','hhjkkkl',0.00,'In Progress','ashisgh','','2026-12-15 04:54:30',NULL,NULL,NULL,NULL),(7,'ACT-2026-07',NULL,'Farm 1 (South Block)',NULL,'vegatables',NULL,'Kharif 2025-26','Sowing / Planting','2026-08-15 00:00:00','4','tractor','papped',9500.00,'In Progress','jay','','2026-12-15 06:02:43',NULL,NULL,NULL,NULL),(8,'ACT-2026-08',NULL,'Farm 1 (South Block)',NULL,'Cotton',NULL,'Rabi 2025','Harvesting (First Picking)','2026-12-16 00:00:00','10','tractor','cotton seeds',10000.00,'Completed','ram','','2026-12-15 06:15:39',NULL,NULL,NULL,NULL),(9,'ACT-2026-09',NULL,'Farm 1 (South Block)',NULL,'Cotton',NULL,'Annual 2025','Sowing / Planting','2026-12-15 00:00:00','','','',89888.00,'In Progress','nnnnnn','','2026-12-15 08:47:45',NULL,NULL,NULL,NULL);
/*!40000 ALTER TABLE `crop_activities` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `crop_categories`
--

DROP TABLE IF EXISTS `crop_categories`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `crop_categories` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `CategoryName` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Description` varchar(250) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `OwnerUserId` int DEFAULT NULL,
  `TenantId` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`Id`),
  UNIQUE KEY `CategoryName` (`CategoryName`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `crop_categories`
--

LOCK TABLES `crop_categories` WRITE;
/*!40000 ALTER TABLE `crop_categories` DISABLE KEYS */;
INSERT INTO `crop_categories` VALUES (1,'Cereals & Grains','Rice, Wheat, Maize, etc.',NULL,NULL),(2,'Commercial / Cash Crops','Cotton, Sugarcane, Tobacco',NULL,NULL),(3,'Vegetables & Horticulture','Tomato, Chilli, Onion',NULL,NULL),(4,'Pulses & Oilseeds','Groundnut, Red Gram, Soya',NULL,NULL);
/*!40000 ALTER TABLE `crop_categories` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `crop_seasons`
--

DROP TABLE IF EXISTS `crop_seasons`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `crop_seasons` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `FarmId` int NOT NULL,
  `CropId` int NOT NULL,
  `SeasonName` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `SowingDate` date NOT NULL,
  `ExpectedHarvestDate` date DEFAULT NULL,
  `ActualHarvestDate` date DEFAULT NULL,
  `AreaAcres` decimal(8,2) NOT NULL,
  `ExpectedYield` decimal(10,2) DEFAULT NULL,
  `ExpectedRevenue` decimal(12,2) DEFAULT NULL,
  `ActualYield` decimal(10,2) DEFAULT NULL,
  `ActualRevenue` decimal(12,2) DEFAULT NULL,
  `Status` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'In Progress',
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`Id`),
  KEY `fk_crop_seasons_farm` (`FarmId`),
  KEY `fk_crop_seasons_crop` (`CropId`),
  CONSTRAINT `fk_crop_seasons_crop` FOREIGN KEY (`CropId`) REFERENCES `crops` (`Id`) ON DELETE CASCADE,
  CONSTRAINT `fk_crop_seasons_farm` FOREIGN KEY (`FarmId`) REFERENCES `farms` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `crop_seasons`
--

LOCK TABLES `crop_seasons` WRITE;
/*!40000 ALTER TABLE `crop_seasons` DISABLE KEYS */;
/*!40000 ALTER TABLE `crop_seasons` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `crop_varieties`
--

DROP TABLE IF EXISTS `crop_varieties`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `crop_varieties` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `Code` varchar(50) NOT NULL,
  `CropId` int DEFAULT NULL,
  `CropName` varchar(150) NOT NULL,
  `VarietyName` varchar(150) NOT NULL,
  `DurationDays` int NOT NULL DEFAULT '120',
  `Season` varchar(50) NOT NULL DEFAULT 'Kharif',
  `ExpectedYield` varchar(100) DEFAULT NULL,
  `Status` varchar(30) NOT NULL DEFAULT 'Active',
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`Id`),
  KEY `IX_crop_varieties_Code` (`Code`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `crop_varieties`
--

LOCK TABLES `crop_varieties` WRITE;
/*!40000 ALTER TABLE `crop_varieties` DISABLE KEYS */;
INSERT INTO `crop_varieties` VALUES (1,'VAR-001',NULL,'Paddy (Rice)','BPT 5204 (Samba Mahsuri)',145,'Kharif','25-30 Qtl/Acre','Active','2026-11-24 09:00:58'),(2,'VAR-002',NULL,'Cotton','BT Cotton-2 (Bollgard II)',160,'Kharif','12-15 Qtl/Acre','Active','2026-11-24 09:00:58'),(3,'VAR-003',NULL,'Chilli','Teja Red (G4 Hybrid)',150,'Kharif-Rabi','20-25 Qtl/Acre','Active','2026-11-24 09:00:58'),(4,'VAR-004',NULL,'Groundnut','TAG-24 (Semi-Dwarf)',110,'Kharif','18-22 Qtl/Acre','Active','2026-11-24 09:00:58'),(5,'VAR-005',NULL,'Maize','Pioneer 3396 Hybrid',105,'Kharif','35-40 Qtl/Acre','Active','2026-11-24 09:00:58'),(6,'VAR-006',NULL,'Tomato','US 440 Determinate',90,'Rabi','250-300 Box/Acre','Active','2026-11-24 09:00:58'),(7,'VAR-007',NULL,'Sugarcane','Co 86032 (Nayana)',360,'Perennial','45-50 Ton/Acre','Active','2026-11-24 09:00:58');
/*!40000 ALTER TABLE `crop_varieties` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `crops`
--

DROP TABLE IF EXISTS `crops`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `crops` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `CategoryId` int DEFAULT NULL,
  `CropCode` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `CropName` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `CropType` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Kharif',
  `DefaultUnit` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Bags',
  `DurationDays` int DEFAULT '120',
  `Status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Active',
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `OwnerUserId` int DEFAULT NULL,
  `TenantId` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`Id`),
  UNIQUE KEY `CropCode` (`CropCode`),
  KEY `fk_crops_category` (`CategoryId`),
  CONSTRAINT `fk_crops_category` FOREIGN KEY (`CategoryId`) REFERENCES `crop_categories` (`Id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `crops`
--

LOCK TABLES `crops` WRITE;
/*!40000 ALTER TABLE `crops` DISABLE KEYS */;
INSERT INTO `crops` VALUES (1,1,'CRP-001','Paddy (Rice)','Kharif','Bags (75kg)',135,'Active','2026-11-17 12:43:22',NULL,NULL),(2,2,'CRP-002','Cotton','Kharif','Quintals',160,'Active','2026-11-17 12:43:22',NULL,NULL),(3,3,'CRP-003','Chilli','Rabi','Quintals',150,'Active','2026-11-17 12:43:22',NULL,NULL),(4,4,'CRP-004','Groundnut','Kharif','Bags (40kg)',110,'Active','2026-11-17 12:43:22',NULL,NULL),(5,1,'CRP-005','Maize','Kharif','Quintals',105,'Active','2026-11-17 12:43:22',NULL,NULL),(6,3,'CRP-006','Tomato','Annual','Crates (25kg)',90,'Active','2026-11-17 12:43:22',NULL,NULL),(7,2,'CRP-007','Sugarcane','Annual','Tonnes',330,'Active','2026-11-17 12:43:22',NULL,NULL);
/*!40000 ALTER TABLE `crops` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `expense_categories`
--

DROP TABLE IF EXISTS `expense_categories`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `expense_categories` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `code` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `name` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `CategoryName` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Description` varchar(250) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `category_group` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `owner_user_id` int DEFAULT NULL,
  `tenant_id` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`Id`),
  UNIQUE KEY `CategoryName` (`CategoryName`)
) ENGINE=InnoDB AUTO_INCREMENT=22 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `expense_categories`
--

LOCK TABLES `expense_categories` WRITE;
/*!40000 ALTER TABLE `expense_categories` DISABLE KEYS */;
INSERT INTO `expense_categories` VALUES (1,'SEEDS','Seeds','Seeds','Seed packets, nursery seedlings, and grafting',1,'2026-11-17 16:05:18',NULL,NULL,NULL),(2,'FERTILIZERS','Fertilizers','Fertilizers','Urea, DAP, Potash, organic manure, vermicompost',1,'2026-11-17 16:05:18',NULL,NULL,NULL),(3,'PESTICIDES','Pesticides','Pesticides','Insecticides, fungicides, weedicides',1,'2026-11-17 16:05:18',NULL,NULL,NULL),(4,'LABOUR_WAGES','Labour Wages','Labour Wages','Daily agricultural labour payments',1,'2026-11-17 16:05:18',NULL,NULL,NULL),(5,'MACHINERY_&_FUEL','Machinery & Fuel','Machinery & Fuel','Diesel, tractor rental, maintenance & repair',1,'2026-11-17 16:05:18',NULL,NULL,NULL),(6,'IRRIGATION_&_ELECTRICITY','Irrigation & Electricity','Irrigation & Electricity','Borewell repair, motor electricity, drip lines',1,'2026-11-17 16:05:18',NULL,NULL,NULL),(7,'HARVESTING_&_TRANSPORT','Harvesting & Transport','Harvesting & Transport','Post-harvest cutting, loading, transport to market',1,'2026-11-17 16:05:18',NULL,NULL,NULL),(8,'OTHER_EXPENSES','Other Expenses','Other Expenses','Miscellaneous operational costs',1,'2026-11-17 16:05:18',NULL,NULL,NULL),(9,'LABOUR','Labour',NULL,'Daily wage labour, field workers, and contract labour',1,'2026-12-07 04:16:08',NULL,NULL,NULL),(10,'MACHINERY','Machinery',NULL,'Tractor rental, combine harvesters, rotavator, thresher, and machinery hire charges',1,'2026-12-07 04:16:08',NULL,NULL,NULL),(11,'DIESEL','Diesel',NULL,'Diesel and fuel for tractors, water pumps, and generators',1,'2026-12-07 04:16:08',NULL,NULL,NULL),(12,'ELECTRICITY','Electricity',NULL,'Farm electricity bills and agricultural motor power charges',1,'2026-12-07 04:16:08',NULL,NULL,NULL),(13,'WATER','Water',NULL,'Water charges, canal cess, irrigation water tanker, and borewell charges',1,'2026-12-07 04:16:08',NULL,NULL,NULL),(14,'TRANSPORTATION','Transportation',NULL,'Freight, haulage, cartage, and produce transportation',1,'2026-12-07 04:16:08',NULL,NULL,NULL),(15,'LAND_PREPARATION','Land Preparation',NULL,'Ploughing, harrowing, levelling, and field bed preparation',1,'2026-12-07 04:16:08',NULL,NULL,NULL),(16,'HARVESTING','Harvesting',NULL,'Harvesting, picking, threshing, and post-harvest handling',1,'2026-12-07 04:16:08',NULL,NULL,NULL),(17,'RENT','Rent',NULL,'Land lease rent, warehouse storage rent, and equipment rent',1,'2026-12-07 04:16:08',NULL,NULL,NULL),(18,'REPAIRS','Repairs',NULL,'Machinery, implement, pump, and farm infrastructure repairs',1,'2026-12-07 04:16:08',NULL,NULL,NULL),(19,'MAINTENANCE','Maintenance',NULL,'Routine servicing, oil changes, fencing, and equipment maintenance',1,'2026-12-07 04:16:08',NULL,NULL,NULL),(20,'LOAN_INTEREST','Loan Interest',NULL,'Interest and finance charges paid on agricultural and equipment loans',1,'2026-12-07 04:16:08',NULL,NULL,NULL),(21,'001','seeds123',NULL,NULL,1,'2026-12-15 07:18:46',NULL,NULL,NULL);
/*!40000 ALTER TABLE `expense_categories` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `expense_items`
--

DROP TABLE IF EXISTS `expense_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `expense_items` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `expense_id` int NOT NULL DEFAULT '0',
  `item_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Item',
  `Unit` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'unit',
  `Quantity` decimal(18,2) NOT NULL DEFAULT '1.00',
  `unit_price` decimal(18,2) NOT NULL DEFAULT '0.00',
  `total_amount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `Remarks` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`Id`),
  KEY `fk_exp_item_exp` (`expense_id`),
  CONSTRAINT `fk_exp_item_exp` FOREIGN KEY (`expense_id`) REFERENCES `expense_transactions` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `expense_items`
--

LOCK TABLES `expense_items` WRITE;
/*!40000 ALTER TABLE `expense_items` DISABLE KEYS */;
INSERT INTO `expense_items` VALUES (2,1,'fertilizers','unit',1.00,8345.00,8345.00,NULL,'2026-12-10 15:31:55.239050'),(3,2,'expense','kg',200.00,60.00,12000.00,NULL,'2026-12-15 06:07:54.660355'),(5,3,'buying','kg',20.00,68.00,1360.00,NULL,'2026-12-15 07:21:15.832677');
/*!40000 ALTER TABLE `expense_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `expense_payments`
--

DROP TABLE IF EXISTS `expense_payments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `expense_payments` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `expense_id` int NOT NULL DEFAULT '0',
  `payment_date` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `payment_mode` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Cash',
  `Amount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `bank_or_cash` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Cash',
  `reference_no` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Status` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Completed',
  `Remarks` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`Id`),
  KEY `fk_exp_pay_exp` (`expense_id`),
  CONSTRAINT `fk_exp_pay_exp` FOREIGN KEY (`expense_id`) REFERENCES `expense_transactions` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `expense_payments`
--

LOCK TABLES `expense_payments` WRITE;
/*!40000 ALTER TABLE `expense_payments` DISABLE KEYS */;
INSERT INTO `expense_payments` VALUES (1,1,'2026-12-10 00:00:00.000000','Cash',5000.00,'Cash in Hand',NULL,'Completed','Disbursement for EXP-2026-0097 - fertilizers','2026-12-10 15:31:55.240411'),(2,2,'2026-12-15 00:00:00.000000','Cash',4000.00,'Farm Cash',NULL,'Completed','Disbursement for EXP-2026-0098 - expense','2026-12-15 06:07:54.660977');
/*!40000 ALTER TABLE `expense_payments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `expense_transactions`
--

DROP TABLE IF EXISTS `expense_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `expense_transactions` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `ExpenseNo` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ExpenseDate` date DEFAULT NULL,
  `FarmerId` int DEFAULT NULL,
  `FarmId` int DEFAULT NULL,
  `CropId` int DEFAULT NULL,
  `CategoryId` int DEFAULT NULL,
  `SupplierName` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `description` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `amount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `PaymentMode` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Cash',
  `ReferenceNo` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Remarks` text COLLATE utf8mb4_unicode_ci,
  `status` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Paid',
  `receipt_attachment_url` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT NULL,
  `farmer` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `farm` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `crop` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `expense_category` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `supplier` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `category_id` int DEFAULT NULL,
  `expense_no` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `expense_date` datetime DEFAULT NULL,
  `payment_mode` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Cash',
  `reference_no` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `farmer_id` int DEFAULT NULL,
  `owner_user_id` int DEFAULT NULL,
  `tenant_id` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_deleted` tinyint(1) NOT NULL DEFAULT '0',
  `deleted_at` datetime DEFAULT NULL,
  `gross_amount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `discount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `tax_percent` decimal(5,2) NOT NULL DEFAULT '0.00',
  `tax_amount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `other_charges` decimal(18,2) NOT NULL DEFAULT '0.00',
  `subcategory` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `field_parcel` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `season` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `invoice_no` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `invoice_date` datetime(6) DEFAULT NULL,
  `supplier_ref` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `due_date` datetime(6) DEFAULT NULL,
  `bank_account_id` int DEFAULT NULL,
  `cash_account_id` int DEFAULT NULL,
  `row_version` int NOT NULL DEFAULT '1',
  PRIMARY KEY (`Id`),
  UNIQUE KEY `ExpenseNo` (`ExpenseNo`),
  KEY `fk_expense_farmer` (`FarmerId`),
  KEY `fk_expense_farm` (`FarmId`),
  KEY `fk_expense_crop` (`CropId`),
  KEY `fk_expense_category` (`CategoryId`),
  CONSTRAINT `fk_expense_category` FOREIGN KEY (`CategoryId`) REFERENCES `expense_categories` (`Id`),
  CONSTRAINT `fk_expense_crop` FOREIGN KEY (`CropId`) REFERENCES `crops` (`Id`) ON DELETE SET NULL,
  CONSTRAINT `fk_expense_farm` FOREIGN KEY (`FarmId`) REFERENCES `farms` (`Id`) ON DELETE SET NULL,
  CONSTRAINT `fk_expense_farmer` FOREIGN KEY (`FarmerId`) REFERENCES `farmers` (`Id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `expense_transactions`
--

LOCK TABLES `expense_transactions` WRITE;
/*!40000 ALTER TABLE `expense_transactions` DISABLE KEYS */;
INSERT INTO `expense_transactions` VALUES (1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'fertilizers',8345.00,'Cash',NULL,'[Meta: Season=Kharif (Monsoon) | InvDate=2026-12-10 | Bank=Farm Cash | Mode=rate | Disc=500 | Tax=13 | Other=1000]','Partially Paid',NULL,'2026-12-10 20:39:05','2026-12-10 15:31:55','krack','Rain','Paddy (Rice)','Fertilizers','Direct Purchase',2,'EXP-2026-0097','2026-12-10 00:00:00','Cash',NULL,'2026-12-10 15:09:05',6,6,NULL,0,NULL,8345.00,0.00,0.00,0.00,0.00,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,1,2),(2,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'expense',12929.98,'Cash',NULL,'[Subcategory: dap] [Meta: Season=Rabi (Winter) | InvDate=2026-12-15 | Bank=Farm Cash | Mode=rate | Qty=200 | Rate=60 | Disc=1000 | Tax=13 | Other=499.98]','Partially Paid',NULL,'2026-12-15 11:37:54',NULL,'krack','Rain','Paddy (Rice)','Machinery','Direct Purchase',10,'EXP-2026-0098','2026-12-15 00:00:00','Cash',NULL,'2026-12-15 06:07:55',6,6,NULL,0,NULL,12000.00,1000.00,13.00,1430.00,499.98,'dap',NULL,'Rabi (Winter)',NULL,'2026-12-15 00:00:00.000000',NULL,NULL,NULL,1,1),(3,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'buying',1923.80,'Cash',NULL,'[Subcategory: seed] [Meta: Season=Zaid (Summer) | InvDate=2026-12-15 | Bank=Farm Cash | Mode=rate | Qty=20 | Rate=68 | Disc=100 | Tax=13 | Other=500]','Pending',NULL,'2026-12-15 12:50:46','2026-12-15 07:21:16','Prathap G','coconut','Cotton','seeds123','National Seeds Corporation',21,'EXP-2026-0099','2026-12-15 00:00:00','Cash',NULL,'2026-12-15 07:20:47',21,6,NULL,0,NULL,1360.00,100.00,13.00,163.80,500.00,'seed',NULL,'Zaid (Summer)',NULL,'2026-12-15 00:00:00.000000',NULL,NULL,NULL,1,2);
/*!40000 ALTER TABLE `expense_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `farm_documents`
--

DROP TABLE IF EXISTS `farm_documents`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `farm_documents` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `FarmId` int NOT NULL,
  `DocumentType` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `DocumentNumber` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `FileName` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `FileUrl` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `FilePath` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `FileSize` bigint DEFAULT '0',
  `ContentType` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `UploadedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`Id`),
  KEY `fk_fdoc_farm` (`FarmId`),
  CONSTRAINT `fk_fdoc_farm` FOREIGN KEY (`FarmId`) REFERENCES `farms` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `farm_documents`
--

LOCK TABLES `farm_documents` WRITE;
/*!40000 ALTER TABLE `farm_documents` DISABLE KEYS */;
/*!40000 ALTER TABLE `farm_documents` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `farm_land_details`
--

DROP TABLE IF EXISTS `farm_land_details`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `farm_land_details` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `FarmId` int NOT NULL,
  `SurveyNumber` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `LandArea` decimal(18,2) NOT NULL DEFAULT '0.00',
  `AreaUnit` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Acres',
  `LandType` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Wetland',
  `IrrigationSourceId` int DEFAULT NULL,
  `SoilTypeId` int DEFAULT NULL,
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `BoundariesNorth` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `BoundariesSouth` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `BoundariesEast` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `BoundariesWest` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Remarks` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `UpdatedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`Id`),
  KEY `fk_fld_farm` (`FarmId`),
  KEY `fk_fld_irrigation` (`IrrigationSourceId`),
  KEY `fk_fld_soil` (`SoilTypeId`),
  CONSTRAINT `fk_fld_farm` FOREIGN KEY (`FarmId`) REFERENCES `farms` (`Id`) ON DELETE CASCADE,
  CONSTRAINT `fk_fld_irrigation` FOREIGN KEY (`IrrigationSourceId`) REFERENCES `irrigation_sources` (`Id`) ON DELETE SET NULL,
  CONSTRAINT `fk_fld_soil` FOREIGN KEY (`SoilTypeId`) REFERENCES `soil_types` (`Id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `farm_land_details`
--

LOCK TABLES `farm_land_details` WRITE;
/*!40000 ALTER TABLE `farm_land_details` DISABLE KEYS */;
INSERT INTO `farm_land_details` VALUES (3,5,'123/5',40.00,'Acres','Agricultural',1,2,'2026-12-15 06:16:57',NULL,NULL,NULL,NULL,'growing',NULL),(4,6,'13566/5',15.00,'Acres','Agricultural',3,1,'2026-12-15 06:53:12',NULL,NULL,NULL,NULL,NULL,NULL);
/*!40000 ALTER TABLE `farm_land_details` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `farmer_addresses`
--

DROP TABLE IF EXISTS `farmer_addresses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `farmer_addresses` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `FarmerId` int NOT NULL,
  `Address` varchar(250) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `AddressType` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Permanent',
  `DoorNo` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Street` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Village` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Mandal` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `District` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `State` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `PinCode` varchar(10) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`Id`),
  KEY `fk_farmer_addresses_farmer` (`FarmerId`),
  CONSTRAINT `fk_farmer_addresses_farmer` FOREIGN KEY (`FarmerId`) REFERENCES `farmers` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `farmer_addresses`
--

LOCK TABLES `farmer_addresses` WRITE;
/*!40000 ALTER TABLE `farmer_addresses` DISABLE KEYS */;
INSERT INTO `farmer_addresses` VALUES (1,6,NULL,'Permanent',NULL,NULL,'cloud','sky','universe','Telangana','500016'),(3,21,NULL,'Permanent',NULL,NULL,'Kondapur','Siddipet','Siddipet','Telangana','502103');
/*!40000 ALTER TABLE `farmer_addresses` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `farmer_bank_accounts`
--

DROP TABLE IF EXISTS `farmer_bank_accounts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `farmer_bank_accounts` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `FarmerId` int NOT NULL,
  `BankName` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `BranchName` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `AccountNumber` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `IFSC` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `IfscCode` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `AccountHolderName` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `IsPrimary` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`Id`),
  KEY `fk_farmer_bank_farmer` (`FarmerId`),
  CONSTRAINT `fk_farmer_bank_farmer` FOREIGN KEY (`FarmerId`) REFERENCES `farmers` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `farmer_bank_accounts`
--

LOCK TABLES `farmer_bank_accounts` WRITE;
/*!40000 ALTER TABLE `farmer_bank_accounts` DISABLE KEYS */;
INSERT INTO `farmer_bank_accounts` VALUES (1,21,'State Bank of India',NULL,'20394857162','SBIN0001045',NULL,NULL,1);
/*!40000 ALTER TABLE `farmer_bank_accounts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `farmers`
--

DROP TABLE IF EXISTS `farmers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `farmers` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `FarmerCode` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `FarmerName` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `FatherOrHusbandName` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `FatherSpouseName` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Mobile` varchar(15) COLLATE utf8mb4_unicode_ci NOT NULL,
  `AlternateMobile` varchar(15) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Email` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `AadhaarNo` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Village` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT '',
  `Mandal` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT '',
  `District` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT '',
  `TotalLand` decimal(18,2) NOT NULL DEFAULT '0.00',
  `State` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Andhra Pradesh',
  `PinCode` varchar(10) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `TotalLandAcres` decimal(8,2) NOT NULL DEFAULT '0.00',
  `Status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Active',
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `UpdatedAt` datetime DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  `OwnerUserId` int DEFAULT NULL,
  `TenantId` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`Id`),
  UNIQUE KEY `FarmerCode` (`FarmerCode`),
  KEY `idx_farmer_code` (`FarmerCode`),
  KEY `idx_farmer_mobile` (`Mobile`)
) ENGINE=InnoDB AUTO_INCREMENT=22 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `farmers`
--

LOCK TABLES `farmers` WRITE;
/*!40000 ALTER TABLE `farmers` DISABLE KEYS */;
INSERT INTO `farmers` VALUES (1,'FMR-001','prathap','Venkat Reddy','Venkat Reddy','9849100001',NULL,NULL,NULL,'Kankipadu','Kankipadu','Krishna',100.00,'Andhra Pradesh',NULL,8.00,'Active','2026-11-17 12:43:22','2026-11-19 16:35:43',NULL,NULL),(3,'FRM-002','sriram','jaya krishna',NULL,'9783627186','2345678987','dfghjkkmnbv@gmail.com',NULL,'','','',10.00,'Andhra Pradesh',NULL,0.00,'Inactive','2026-11-18 06:33:23','2026-11-19 11:19:10',NULL,NULL),(4,'FRM-003','Pratap','Prata',NULL,'9988776655',NULL,NULL,NULL,'','','',0.00,'Andhra Pradesh',NULL,0.00,'Active','2026-11-18 06:56:25',NULL,NULL,NULL),(5,'FRM-004','rahul','sdfghbvc',NULL,'1345678909','1234567876','dsfdfgkjhgfd@gmail.com',NULL,'','','',0.00,'Andhra Pradesh',NULL,0.00,'Active','2026-11-19 05:37:11',NULL,NULL,NULL),(6,'FRM-005','krack','King',NULL,'9876543211',NULL,NULL,NULL,'','','',0.00,'Andhra Pradesh',NULL,0.00,'Active','2026-11-20 05:28:36',NULL,NULL,NULL),(21,'FARM-2024-000','Prathap G','G. Narayana',NULL,'9198491287','9849123456','gprathap922@gmail.com','369852147012','Kondapur','Siddipet','Siddipet',100.00,'Andhra Pradesh',NULL,0.00,'Active','2026-12-01 08:10:22','2026-12-01 09:51:18',NULL,NULL);
/*!40000 ALTER TABLE `farmers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `farms`
--

DROP TABLE IF EXISTS `farms`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `farms` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `FarmerId` int NOT NULL,
  `FarmName` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `SurveyNumber` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `LandArea` decimal(8,2) NOT NULL DEFAULT '0.00',
  `AreaUnit` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Acres',
  `LandType` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Wetland',
  `OwnershipType` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Owned',
  `Village` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Mandal` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `District` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `State` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Andhra Pradesh',
  `Pincode` varchar(10) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `IrrigationType` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Borewell',
  `SoilType` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Black Soil',
  `Status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Active',
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `UpdatedAt` datetime DEFAULT NULL,
  `OwnerUserId` int DEFAULT NULL,
  `TenantId` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`Id`),
  KEY `fk_farms_farmer` (`FarmerId`),
  CONSTRAINT `fk_farms_farmer` FOREIGN KEY (`FarmerId`) REFERENCES `farmers` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `farms`
--

LOCK TABLES `farms` WRITE;
/*!40000 ALTER TABLE `farms` DISABLE KEYS */;
INSERT INTO `farms` VALUES (5,21,'coconut',NULL,0.00,'Acres','Wetland','Owned','Kothapally','hyderabad','rangareddy','Andhra Pradesh',NULL,'Borewell','Black Soil','Active','2026-12-15 06:16:57',NULL,NULL,NULL),(6,21,'mango',NULL,0.00,'Acres','Wetland','Owned','sfdghj','asdfghjk','aszdxfghjkhgfds','Andhra Pradesh',NULL,'Borewell','Black Soil','Active','2026-12-15 06:53:12',NULL,NULL,NULL);
/*!40000 ALTER TABLE `farms` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `finance_payments`
--

DROP TABLE IF EXISTS `finance_payments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `finance_payments` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `PaymentNo` varchar(50) NOT NULL,
  `Date` datetime NOT NULL,
  `Party` varchar(150) NOT NULL,
  `PaymentType` varchar(100) NOT NULL DEFAULT 'Supplier payment',
  `ReferenceTransaction` varchar(100) DEFAULT NULL,
  `Amount` decimal(18,2) NOT NULL,
  `PaymentMode` varchar(50) NOT NULL DEFAULT 'Bank',
  `BankAccount` varchar(150) NOT NULL,
  `ReferenceNo` varchar(100) DEFAULT NULL,
  `Remarks` varchar(500) DEFAULT NULL,
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `Purpose` varchar(150) NOT NULL DEFAULT 'Supplier Payment',
  `Category` varchar(120) NOT NULL DEFAULT 'General Outflow',
  `PayeeType` varchar(100) NOT NULL DEFAULT 'Supplier / Vendor',
  `ContactInfo` varchar(100) DEFAULT NULL,
  `Farm` varchar(150) DEFAULT NULL,
  `FieldParcel` varchar(120) DEFAULT NULL,
  `Crop` varchar(120) DEFAULT NULL,
  `Season` varchar(100) DEFAULT NULL,
  `RefType` varchar(50) NOT NULL DEFAULT 'None',
  `OriginalAmount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `OutstandingAmount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `AdditionalCharges` decimal(18,2) NOT NULL DEFAULT '0.00',
  `Discount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `TotalAmount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `BankAccountId` int DEFAULT NULL,
  `ChequeNo` varchar(100) DEFAULT NULL,
  `ChequeDate` datetime DEFAULT NULL,
  `SupplierId` bigint DEFAULT NULL,
  `LabourId` int DEFAULT NULL,
  `Status` varchar(30) NOT NULL DEFAULT 'Completed',
  `CancellationReason` varchar(300) DEFAULT NULL,
  `CancelledAt` datetime DEFAULT NULL,
  `UpdatedAt` datetime DEFAULT NULL,
  `FarmerId` int DEFAULT NULL,
  `OwnerUserId` int DEFAULT NULL,
  `TenantId` varchar(64) DEFAULT NULL,
  `CashAccountId` int DEFAULT NULL,
  `IsDeleted` tinyint(1) NOT NULL DEFAULT '0',
  `DeletedAt` datetime DEFAULT NULL,
  `RowVersion` int NOT NULL DEFAULT '1',
  PRIMARY KEY (`Id`),
  KEY `IX_finance_payments_PaymentNo` (`PaymentNo`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `finance_payments`
--

LOCK TABLES `finance_payments` WRITE;
/*!40000 ALTER TABLE `finance_payments` DISABLE KEYS */;
INSERT INTO `finance_payments` VALUES (1,'PAY-2026-0316','2026-11-21 09:00:58','GreenGrow Supplies','Supplier payment','PUR-2026-0042',18500.00,'Bank','AGRIMAN Farm Account','UTR-09133','Fertilizer purchase settlement','2026-11-24 09:00:58','Supplier Payment','General Outflow','Supplier / Vendor',NULL,NULL,NULL,NULL,NULL,'None',18500.00,0.00,0.00,0.00,18500.00,NULL,NULL,NULL,NULL,NULL,'Completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,1),(2,'PAY-2026-0315','2026-11-19 09:00:58','Village Labour Group','Labour payment','EXP-2026-0097',8400.00,'Cash','Farm Cash','','Weeding work wage payment','2026-11-24 09:00:58','Supplier Payment','General Outflow','Supplier / Vendor',NULL,NULL,NULL,NULL,NULL,'None',8400.00,0.00,0.00,0.00,8400.00,NULL,NULL,NULL,NULL,NULL,'Completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,1),(3,'PAY-2026-0317','2026-12-02 00:00:00','Jayakrishna Tamarana','Labour Wages',NULL,100000.00,'Bank Transfer','AGRIMAN Farm Account',NULL,NULL,'2026-12-02 06:13:02','Labour Wages','Labour Wages','Financial Institution / Bank',NULL,NULL,NULL,NULL,'Kharif (Monsoon)','None',100000.00,0.00,0.00,0.00,100000.00,1,NULL,NULL,NULL,NULL,'Completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,1);
/*!40000 ALTER TABLE `finance_payments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `finance_receipts`
--

DROP TABLE IF EXISTS `finance_receipts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `finance_receipts` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `ReceiptNo` varchar(50) NOT NULL,
  `Date` datetime NOT NULL,
  `From` varchar(150) NOT NULL,
  `Reference` varchar(100) DEFAULT NULL,
  `Amount` decimal(18,2) NOT NULL,
  `PaymentMode` varchar(50) NOT NULL DEFAULT 'Bank',
  `BankAccount` varchar(150) NOT NULL,
  `Remarks` varchar(500) DEFAULT NULL,
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `Purpose` varchar(150) NOT NULL DEFAULT 'Crop Sales',
  `Category` varchar(120) NOT NULL DEFAULT 'Crop Sales',
  `PayerType` varchar(100) NOT NULL DEFAULT 'Wholesale Buyer / Trader',
  `ContactInfo` varchar(100) DEFAULT NULL,
  `Farm` varchar(150) DEFAULT NULL,
  `FieldParcel` varchar(120) DEFAULT NULL,
  `Crop` varchar(120) DEFAULT NULL,
  `Season` varchar(100) DEFAULT NULL,
  `RefType` varchar(50) NOT NULL DEFAULT 'None',
  `OriginalAmount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `OutstandingAmount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `Discount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `OtherCharges` decimal(18,2) NOT NULL DEFAULT '0.00',
  `FinalAmount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `BankAccountId` int DEFAULT NULL,
  `TransactionRef` varchar(100) DEFAULT NULL,
  `ChequeNo` varchar(100) DEFAULT NULL,
  `ChequeDate` datetime DEFAULT NULL,
  `BuyerId` int DEFAULT NULL,
  `SaleId` int DEFAULT NULL,
  `Status` varchar(30) NOT NULL DEFAULT 'Completed',
  `CancellationReason` varchar(300) DEFAULT NULL,
  `CancelledAt` datetime DEFAULT NULL,
  `UpdatedAt` datetime DEFAULT NULL,
  `FarmerId` int DEFAULT NULL,
  `OwnerUserId` int DEFAULT NULL,
  `TenantId` varchar(64) DEFAULT NULL,
  `CashAccountId` int DEFAULT NULL,
  `IsDeleted` tinyint(1) NOT NULL DEFAULT '0',
  `DeletedAt` datetime DEFAULT NULL,
  `RowVersion` int NOT NULL DEFAULT '1',
  PRIMARY KEY (`Id`),
  KEY `IX_finance_receipts_ReceiptNo` (`ReceiptNo`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `finance_receipts`
--

LOCK TABLES `finance_receipts` WRITE;
/*!40000 ALTER TABLE `finance_receipts` DISABLE KEYS */;
INSERT INTO `finance_receipts` VALUES (1,'REC-2026-0194','2026-11-22 09:00:58','Sri Lakshmi Traders','INC-2026-0142',175000.00,'Bank','AGRIMAN Farm Account','Advance against paddy sale','2026-11-24 09:00:58','Crop Sales','Crop Sales','Wholesale Buyer / Trader',NULL,NULL,NULL,NULL,NULL,'None',175000.00,0.00,0.00,0.00,175000.00,NULL,NULL,NULL,NULL,NULL,NULL,'Completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,1),(2,'REC-2026-0193','2026-11-20 09:00:58','Dairy Cooperative','INC-2026-0141',34440.00,'UPI','Farm Cash','Milk collection settlement','2026-11-24 09:00:58','Crop Sales','Crop Sales','Wholesale Buyer / Trader',NULL,NULL,NULL,NULL,NULL,'None',34440.00,0.00,0.00,0.00,34440.00,NULL,NULL,NULL,NULL,NULL,NULL,'Completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,1),(3,'REC-2026-0195','2026-12-02 00:00:00','P. Satyanarayana',NULL,2000000.00,'Bank Transfer','AGRIMAN Farm Account',NULL,'2026-12-02 06:13:49','Maize Sales Collection','Maize Sales Collection','Retail Customer','9848022334','Rain',NULL,'Maize','Kharif (Monsoon)','None',2000000.00,0.00,0.00,0.00,2000000.00,1,NULL,NULL,NULL,5,NULL,'Completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,1);
/*!40000 ALTER TABLE `finance_receipts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `income_categories`
--

DROP TABLE IF EXISTS `income_categories`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `income_categories` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `Code` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `Name` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Source` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `CategoryName` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Description` varchar(250) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `IsActive` tinyint(1) NOT NULL DEFAULT '1',
  `Status` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Active',
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `OwnerUserId` int DEFAULT NULL,
  `TenantId` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`Id`),
  UNIQUE KEY `CategoryName` (`CategoryName`)
) ENGINE=InnoDB AUTO_INCREMENT=10 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `income_categories`
--

LOCK TABLES `income_categories` WRITE;
/*!40000 ALTER TABLE `income_categories` DISABLE KEYS */;
INSERT INTO `income_categories` VALUES (1,'INC-CAT-1','Crop Sales',NULL,'Crop Sales','Revenue earned by selling harvested crops',1,'Active','2026-11-26 15:43:50',NULL,NULL),(2,'INC-CAT-2','Government Subsidy',NULL,'Government Subsidy','Direct benefit transfers and agricultural subsidies',1,'Active','2026-11-26 15:43:50',NULL,NULL),(3,'INC-CAT-3','Rental Income',NULL,'Rental Income','Leasing tractors, harvesters, or agricultural land',1,'Active','2026-11-26 15:43:50',NULL,NULL),(4,'INC-CAT-4','Other Income',NULL,'Other Income','Miscellaneous farm receipts',1,'Active','2026-11-26 15:43:50',NULL,NULL),(5,'INC-CAT-002','Milk Sales','Dairy Operations',NULL,'Revenue from daily or cooperative milk sales',1,'Active','2026-12-07 04:16:07',NULL,NULL),(6,'INC-CAT-003','Animal Sales','Livestock Operations',NULL,'Revenue from livestock and cattle sales',1,'Active','2026-12-07 04:16:07',NULL,NULL),(7,'INC-CAT-005','Loan Received','Bank / Lender',NULL,'Loan proceeds received into farm accounts (financing inflow)',1,'Active','2026-12-07 04:16:07',NULL,NULL),(8,'001','Jayakrishna','Fruits and Vegetables Sales',NULL,NULL,1,'Active','2026-12-10 15:49:14',NULL,NULL),(9,'INC-CAT-009','coconut','coconut',NULL,NULL,1,'Active','2026-12-15 07:08:03',NULL,NULL);
/*!40000 ALTER TABLE `income_categories` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `income_payments`
--

DROP TABLE IF EXISTS `income_payments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `income_payments` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `TransactionId` int NOT NULL,
  `Amount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `PaymentMode` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Cash',
  `BankOrCash` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ReferenceNumber` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `PaymentDate` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`Id`),
  KEY `fk_inc_pay_tx` (`TransactionId`),
  CONSTRAINT `fk_inc_pay_tx` FOREIGN KEY (`TransactionId`) REFERENCES `income_transactions` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `income_payments`
--

LOCK TABLES `income_payments` WRITE;
/*!40000 ALTER TABLE `income_payments` DISABLE KEYS */;
/*!40000 ALTER TABLE `income_payments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `income_transaction_items`
--

DROP TABLE IF EXISTS `income_transaction_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `income_transaction_items` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `TransactionId` int NOT NULL,
  `ItemName` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Quantity` decimal(18,2) DEFAULT '0.00',
  `Unit` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Bags',
  `Rate` decimal(18,2) DEFAULT '0.00',
  `TotalAmount` decimal(18,2) DEFAULT '0.00',
  PRIMARY KEY (`Id`),
  KEY `fk_inc_item_tx` (`TransactionId`),
  CONSTRAINT `fk_inc_item_tx` FOREIGN KEY (`TransactionId`) REFERENCES `income_transactions` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `income_transaction_items`
--

LOCK TABLES `income_transaction_items` WRITE;
/*!40000 ALTER TABLE `income_transaction_items` DISABLE KEYS */;
INSERT INTO `income_transaction_items` VALUES (1,1,'Paddy (Rice)',100.00,'kg',70.00,7000.00),(2,2,'Paddy (Rice)',100000.00,'kg',80.00,8000000.00),(3,3,'Tomato',60.00,'kg',40.00,2400.00),(4,4,'Paddy (Rice)',400.00,'kg',80.00,32000.00),(5,5,'Cotton',100.00,'kg',100.00,10000.00);
/*!40000 ALTER TABLE `income_transaction_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `income_transactions`
--

DROP TABLE IF EXISTS `income_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `income_transactions` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `IncomeNo` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `IncomeDate` date NOT NULL,
  `FarmerId` int DEFAULT NULL,
  `Farm` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `Crop` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Buyer` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `GrossAmount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `Discount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `OtherCharges` decimal(18,2) NOT NULL DEFAULT '0.00',
  `NetAmount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `Status` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Completed',
  `FarmId` int DEFAULT NULL,
  `CropId` int DEFAULT NULL,
  `CategoryId` int NOT NULL,
  `BuyerName` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Amount` decimal(18,2) DEFAULT '0.00',
  `PaymentMode` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Cash',
  `ReferenceNo` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Remarks` text COLLATE utf8mb4_unicode_ci,
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `OwnerUserId` int DEFAULT NULL,
  `TenantId` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `IsDeleted` tinyint(1) NOT NULL DEFAULT '0',
  `DeletedAt` datetime DEFAULT NULL,
  `BankAccountId` int DEFAULT NULL,
  `CashAccountId` int DEFAULT NULL,
  `RowVersion` int NOT NULL DEFAULT '1',
  `Description` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `IncomeSource` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Season` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `FieldParcel` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `PaymentTerms` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `DueDate` datetime(6) DEFAULT NULL,
  `InvoiceNo` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `UpdatedAt` datetime(6) DEFAULT NULL,
  PRIMARY KEY (`Id`),
  UNIQUE KEY `IncomeNo` (`IncomeNo`),
  KEY `fk_income_farmer` (`FarmerId`),
  KEY `fk_income_farm` (`FarmId`),
  KEY `fk_income_crop` (`CropId`),
  KEY `fk_income_category` (`CategoryId`),
  CONSTRAINT `fk_income_category` FOREIGN KEY (`CategoryId`) REFERENCES `income_categories` (`Id`),
  CONSTRAINT `fk_income_crop` FOREIGN KEY (`CropId`) REFERENCES `crops` (`Id`) ON DELETE SET NULL,
  CONSTRAINT `fk_income_farm` FOREIGN KEY (`FarmId`) REFERENCES `farms` (`Id`) ON DELETE SET NULL,
  CONSTRAINT `fk_income_farmer` FOREIGN KEY (`FarmerId`) REFERENCES `farmers` (`Id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `income_transactions`
--

LOCK TABLES `income_transactions` WRITE;
/*!40000 ALTER TABLE `income_transactions` DISABLE KEYS */;
INSERT INTO `income_transactions` VALUES (1,'INC-20261210-0001','2026-12-10',6,'Rain','Paddy (Rice)','Annapurna Rice Millers',7000.00,200.00,1000.00,7800.00,'Cancelled',NULL,NULL,1,NULL,0.00,'Cash',NULL,'[Meta: Terms=Net 15 Days; Due=2027-01-10; Rcvd=3000; Pend=4800; Src=Fruits and Vegetables Sales]','2026-12-10 15:00:30',6,NULL,1,'2026-12-15 07:16:10',NULL,NULL,2,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-12-15 07:16:10.209772'),(2,'INC-20261210-0002','2026-12-10',6,'Rain','Paddy (Rice)','Annapurna Rice Millers',8000000.00,1000.00,700.00,7999700.00,'Cancelled',NULL,NULL,1,NULL,0.00,'Cash',NULL,'[Meta: Terms=Net 60 Days; Due=2027-02-10; Rcvd=5000000; Pend=2999700; Src=Fruits and Vegetables Sales]','2026-12-10 16:07:48',6,NULL,1,'2026-12-15 07:15:47',NULL,NULL,2,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-12-15 07:15:46.937018'),(3,'INC-20261215-0001','2026-12-15',6,'Rain','Tomato','Annapurna Rice Millers',2400.00,2.00,1.00,2399.00,'Cancelled',NULL,NULL,1,NULL,0.00,'Cash',NULL,'[Meta: Season=Off-Season Greenhouse; Terms=50% Advance / 50% on Delivery; Due=2026-12-17; Rcvd=0; Pend=2399; Src=Harvest Crop Sales; Inv=INV- 2026 - 09; Parcel=plot no 4; Desc=paddy bulk sale frm noth]','2026-12-15 04:38:06',6,NULL,1,'2026-12-15 07:16:18',1,NULL,2,'paddy bulk sale frm noth','Harvest Crop Sales','Off-Season Greenhouse','plot no 4','50% Advance / 50% on Delivery','2026-12-17 00:00:00.000000','INV- 2026 - 09','2026-12-15 07:16:18.068920'),(4,'INC-20261215-0002','2026-12-15',6,'Rain','Paddy (Rice)','Kisan Export & Trading Co',32000.00,2000.00,500.00,30500.00,'Cancelled',NULL,NULL,1,NULL,0.00,'Cash',NULL,'[Meta: Season=Zaid (Summer); Terms=Immediate / Cash on Delivery; Due=2026-12-16; Rcvd=15250; Pend=15250; Src=Harvest Crop Sales]','2026-12-15 05:53:19',6,NULL,1,'2026-12-15 07:16:04',NULL,1,2,NULL,'Harvest Crop Sales','Zaid (Summer)',NULL,'Immediate / Cash on Delivery','2026-12-16 00:00:00.000000',NULL,'2026-12-15 07:16:04.238751'),(5,'INC-20261215-0003','2026-12-15',21,'coconut','Cotton','sriram',10000.00,500.00,500.00,10000.00,'Pending',NULL,NULL,9,NULL,0.00,'Cash',NULL,'[Meta: Terms=Immediate / Cash on Delivery; Due=2026-12-16; Rcvd=0; Pend=10000; Src=Harvest Crop Sales]','2026-12-15 07:15:31',6,NULL,0,NULL,NULL,1,1,NULL,'Harvest Crop Sales',NULL,NULL,'Immediate / Cash on Delivery','2026-12-16 00:00:00.000000',NULL,NULL);
/*!40000 ALTER TABLE `income_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `inventory`
--

DROP TABLE IF EXISTS `inventory`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `inventory` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `ProductId` int NOT NULL,
  `StorageLocation` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Main Warehouse',
  `CurrentStock` decimal(10,2) NOT NULL DEFAULT '0.00',
  `ReservedStock` decimal(18,2) NOT NULL DEFAULT '0.00',
  `LastUpdated` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`Id`),
  KEY `fk_inventory_product` (`ProductId`),
  CONSTRAINT `fk_inventory_product` FOREIGN KEY (`ProductId`) REFERENCES `products` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=21 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `inventory`
--

LOCK TABLES `inventory` WRITE;
/*!40000 ALTER TABLE `inventory` DISABLE KEYS */;
INSERT INTO `inventory` VALUES (6,5,'Main Warehouse',60.00,0.00,'2026-12-04 09:08:04'),(7,6,'Main Warehouse',16.00,0.00,'2026-12-04 09:08:07'),(8,7,'Central Warehouse',60.00,0.00,'2026-12-15 06:44:24'),(9,8,'Main Warehouse',8.00,0.00,'2026-12-15 06:43:13'),(10,9,'Main Warehouse',0.00,0.00,'2026-12-04 09:07:40'),(11,10,'North Field Storage Godown',77.00,0.00,'2026-12-15 07:01:34'),(13,5,'North Field Storage Godown',15.00,0.00,'2026-12-04 09:08:04'),(14,7,'South Orchard Shed',30.00,0.00,'2026-12-04 09:08:06'),(15,10,'Main Warehouse',17.00,0.00,'2026-12-15 06:42:40'),(16,12,'Main Warehouse',1.00,0.00,'2026-12-15 06:53:54'),(17,8,'Lake Farm Depot',10.00,0.00,'2026-12-15 06:43:13'),(18,7,'Lake Farm Depot',100.00,0.00,'2026-12-15 06:44:24');
/*!40000 ALTER TABLE `inventory` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `inventory_transactions`
--

DROP TABLE IF EXISTS `inventory_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `inventory_transactions` (
  `Id` bigint NOT NULL AUTO_INCREMENT,
  `ProductId` int NOT NULL,
  `TransactionDate` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `TransactionType` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Quantity` decimal(18,2) NOT NULL,
  `UnitPrice` decimal(18,2) NOT NULL DEFAULT '0.00',
  `StorageLocation` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Main Warehouse',
  `ReferenceType` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ReferenceNumber` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Notes` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `BalanceAfterTransaction` decimal(18,2) NOT NULL DEFAULT '0.00',
  `FarmId` int DEFAULT NULL,
  `CropId` int DEFAULT NULL,
  PRIMARY KEY (`Id`),
  KEY `fk_inv_tx_prod` (`ProductId`),
  CONSTRAINT `fk_inv_tx_prod` FOREIGN KEY (`ProductId`) REFERENCES `products` (`Id`) ON DELETE RESTRICT
) ENGINE=InnoDB AUTO_INCREMENT=44 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `inventory_transactions`
--

LOCK TABLES `inventory_transactions` WRITE;
/*!40000 ALTER TABLE `inventory_transactions` DISABLE KEYS */;
INSERT INTO `inventory_transactions` VALUES (8,5,'2026-12-04 09:07:39','StockIn',60.00,270.00,'Main Warehouse','InitialStock','INIT-PRD-021','Initial balance recorded on product creation',60.00,NULL,NULL),(9,6,'2026-12-04 09:07:40','StockIn',18.00,1350.00,'Main Warehouse','InitialStock','INIT-PRD-022','Initial balance recorded on product creation',18.00,NULL,NULL),(10,7,'2026-12-04 09:07:40','StockIn',150.00,68.00,'Central Warehouse','InitialStock','INIT-PRD-023','Initial balance recorded on product creation',150.00,NULL,NULL),(11,8,'2026-12-04 09:07:40','StockIn',8.00,480.00,'Main Warehouse','InitialStock','INIT-PRD-024','Initial balance recorded on product creation',8.00,NULL,NULL),(12,10,'2026-12-04 09:07:40','StockIn',30.00,185.00,'North Field Storage Godown','InitialStock','INIT-PRD-026','Initial balance recorded on product creation',30.00,NULL,NULL),(13,5,'2026-11-29 14:37:50','StockIn',40.00,270.00,'Main Warehouse','Purchase','PUR-20261204-0001','Ref:PUR-20261204-0001 | Supplier:IFFCO Agro Supplies | Kharif urea consignment',100.00,3,1),(14,7,'2026-12-01 14:38:00','StockIn',80.00,68.00,'Central Warehouse','Purchase','PUR-20261204-0002','Ref:PUR-20261204-0002 | Supplier:National Seeds Corporation | Samba Mahsuri seeds',230.00,4,2),(15,8,'2026-12-03 14:38:01','StockIn',10.00,480.00,'Main Warehouse','Purchase','PUR-20261204-0003','Ref:PUR-20261204-0003 | Supplier:Coromandel Agro Chemicals | Herbicide batch replenishment',18.00,3,3),(16,5,'2026-12-04 09:08:02','StockOut',-25.00,270.00,'Main Warehouse','FieldUsage','SOUT-2026-001','Ref:WO-2026-401 | FarmId:3 | CropId:1 | IssuedTo:North Block Plot 3 - Ramesh | Purpose:Field Application | Top dressing application',75.00,3,1),(17,7,'2026-12-04 09:08:03','StockOut',-40.00,68.00,'Central Warehouse','FieldUsage','SOUT-2026-002','Ref:WO-2026-402 | FarmId:4 | CropId:2 | IssuedTo:East Nursery Plot 1 - Suresh | Purpose:Nursery Sowing | Nursery bed preparation',190.00,4,2),(18,5,'2026-12-04 09:08:04','TransferOut',-15.00,270.00,'Main Warehouse','Transfer','STR-2026-001-OUT','To:North Field Storage Godown | Ref:TRF-2026-001 | Dispatched for block 4 spraying',60.00,NULL,NULL),(19,5,'2026-12-04 09:08:04','TransferIn',15.00,270.00,'North Field Storage Godown','Transfer','STR-2026-001-IN','From:Main Warehouse | Ref:TRF-2026-001 | Dispatched for block 4 spraying',15.00,NULL,NULL),(20,7,'2026-12-04 09:08:06','TransferOut',-30.00,68.00,'Central Warehouse','Transfer','STR-2026-002-OUT','To:South Orchard Shed | Ref:TRF-2026-002 | Reserve seed allocation',160.00,NULL,NULL),(21,7,'2026-12-04 09:08:06','TransferIn',30.00,68.00,'South Orchard Shed','Transfer','STR-2026-002-IN','From:Central Warehouse | Ref:TRF-2026-002 | Reserve seed allocation',30.00,NULL,NULL),(22,6,'2026-12-04 09:08:07','Adjustment',-2.00,1350.00,'Main Warehouse','StockAdjustment','ADJ-2026-0001','Adjustment (Decrease): Diff -2.00 | ApprovedBy:Prathap (Farm Manager) | Reason:Damaged Stock / Moisture | 2 moisture-caked bags written off',16.00,NULL,NULL),(23,10,'2026-12-04 09:08:07','Adjustment',17.00,185.00,'North Field Storage Godown','StockAdjustment','ADJ-2026-0002','Adjustment (Increase): Diff +17.00 | ApprovedBy:Warehouse Supervisor | Reason:Physical Count Discrepancy | Found 2 extra units on top shelf',47.00,NULL,NULL),(24,10,'2026-12-15 00:00:00','StockIn',27.00,100.00,'Main Warehouse','Purchase','PUR-20261215-0004','Ref:PUR-20261215-0004 | Supplier:National Seeds Corporation',27.00,5,1),(25,10,'2026-12-15 00:00:00','TransferOut',-10.00,185.00,'Main Warehouse','Transfer','STR-2026-003-OUT','To:North Field Storage Godown | Ref:TRF-9398',17.00,NULL,NULL),(26,10,'2026-12-15 00:00:00','TransferIn',10.00,185.00,'North Field Storage Godown','Transfer','STR-2026-003-IN','From:Main Warehouse | Ref:TRF-9398',57.00,NULL,NULL),(27,8,'2026-12-15 00:00:00','TransferOut',-10.00,480.00,'Main Warehouse','Transfer','STR-2026-004-OUT','To:Lake Farm Depot | Ref:TRF-2497',8.00,NULL,NULL),(28,8,'2026-12-15 00:00:00','TransferIn',10.00,480.00,'Lake Farm Depot','Transfer','STR-2026-004-IN','From:Main Warehouse | Ref:TRF-2497',10.00,NULL,NULL),(29,7,'2026-12-15 00:00:00','TransferOut',-100.00,68.00,'Central Warehouse','Transfer','STR-2026-005-OUT','To:Lake Farm Depot | Ref:TRF-4084',60.00,NULL,NULL),(30,7,'2026-12-15 00:00:00','TransferIn',100.00,68.00,'Lake Farm Depot','Transfer','STR-2026-005-IN','From:Central Warehouse | Ref:TRF-4084',100.00,NULL,NULL),(31,12,'2026-12-15 00:00:00','StockIn',1.00,200.00,'Main Warehouse','Purchase','PUR-20261215-0005','Ref:PUR-20261215-0005 | Supplier:National Seeds Corporation',1.00,5,1),(32,10,'2026-12-15 00:00:00','StockIn',20.00,185.00,'North Field Storage Godown','Purchase','SIN-2026-001','Ref:INV-1333 | Supplier:gopi',77.00,NULL,NULL),(33,10,'2026-12-15 00:00:00','StockIn',100.00,185.00,'North Field Storage Godown','Purchase','SIN-2026-002','Ref:INV-3436 | Supplier:gopi',177.00,NULL,NULL),(34,10,'2026-12-15 00:00:00','StockOut',-100.00,185.00,'North Field Storage Godown','FieldUsage','SOUT-2026-003','Ref:ISS-8675 | IssuedTo:Field Farm Operation | Purpose:Crop Sowing',77.00,NULL,NULL);
/*!40000 ALTER TABLE `inventory_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `irrigation_sources`
--

DROP TABLE IF EXISTS `irrigation_sources`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `irrigation_sources` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `Name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Description` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `IsActive` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`Id`),
  UNIQUE KEY `Name` (`Name`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `irrigation_sources`
--

LOCK TABLES `irrigation_sources` WRITE;
/*!40000 ALTER TABLE `irrigation_sources` DISABLE KEYS */;
INSERT INTO `irrigation_sources` VALUES (1,'Borewell','Groundwater deep borewell extraction',1),(2,'Canal','Government canal gravity irrigation',1),(3,'Drip','Precision drip micro-irrigation system',1),(4,'Rain-fed','Monsoon seasonal rain-fed cultivation',1),(5,'Sprinkler','Overhead sprinkler distribution',1),(6,'River Lift','Lift irrigation from perennial river',1);
/*!40000 ALTER TABLE `irrigation_sources` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `labour_attendance`
--

DROP TABLE IF EXISTS `labour_attendance`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `labour_attendance` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `attendance_code` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `attendance_date` date NOT NULL,
  `labour_id` bigint unsigned NOT NULL,
  `farm_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `crop_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `work_type` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `work_basis` enum('Days','Hours') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Days',
  `units_worked` decimal(6,2) NOT NULL DEFAULT '1.00',
  `rate` decimal(10,2) NOT NULL,
  `calculated_amount` decimal(10,2) NOT NULL,
  `amount` decimal(10,2) NOT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `owner_user_id` int DEFAULT NULL,
  `tenant_id` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `attendance_code` (`attendance_code`),
  KEY `fk_labour_attendance_labour` (`labour_id`),
  CONSTRAINT `fk_labour_attendance_labour` FOREIGN KEY (`labour_id`) REFERENCES `labours` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=18 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `labour_attendance`
--

LOCK TABLES `labour_attendance` WRITE;
/*!40000 ALTER TABLE `labour_attendance` DISABLE KEYS */;
INSERT INTO `labour_attendance` VALUES (8,'ATT-008','0001-01-01',7,'Farm 1 (South Block)','Paddy (Rice)','Planting','Days',1.00,450.00,450.00,450.00,'','2026-12-14 22:54:17',NULL,NULL),(9,'ATT-009','0001-01-01',5,'Farm 1 (South Block)','Paddy (Rice)','Planting','Days',1.00,800.00,800.00,800.00,'','2026-12-14 22:54:25',NULL,NULL),(10,'ATT-010','0001-01-01',4,'Farm 1 (South Block)','Paddy (Rice)','Planting','Days',1.00,400.00,400.00,400.00,'','2026-12-14 22:54:30',NULL,NULL),(12,'ATT-012','0001-01-01',5,'Farm 1 (South Block)','Paddy (Rice)','Planting','Days',1.00,800.00,800.00,800.00,'','2026-12-14 22:57:11',NULL,NULL),(13,'ATT-013','0001-01-01',4,'Farm 1 (South Block)','Paddy (Rice)','Planting','Days',1.00,400.00,400.00,400.00,'','2026-12-14 22:58:18',NULL,NULL),(14,'ATT-014','0001-01-01',7,'Farm 1 (South Block)','Paddy (Rice)','Planting','Days',1.00,450.00,450.00,450.00,'','2026-12-14 23:00:23',NULL,NULL),(16,'ATT-016','0001-01-01',7,'Farm 1 (South Block)','Paddy (Rice)','Planting','Days',1.00,450.00,450.00,450.00,'','2026-12-14 23:31:59',NULL,NULL),(17,'ATT-017','0001-01-01',5,'Farm 2 (East Canal Plot)','Chilli','Harvesting','Days',9.00,800.00,7200.00,7200.00,'','2026-12-15 00:52:44',NULL,NULL);
/*!40000 ALTER TABLE `labour_attendance` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `labour_payments`
--

DROP TABLE IF EXISTS `labour_payments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `labour_payments` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `payment_code` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `payment_date` date NOT NULL,
  `labour_id` bigint unsigned NOT NULL,
  `amount_paid` decimal(10,2) NOT NULL,
  `payment_mode` enum('Cash','Bank Transfer','UPI','Cheque') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Cash',
  `reference_no` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `period_start` date DEFAULT NULL,
  `period_end` date DEFAULT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `owner_user_id` int DEFAULT NULL,
  `tenant_id` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `payment_code` (`payment_code`),
  KEY `fk_labour_payments_labour` (`labour_id`),
  CONSTRAINT `fk_labour_payments_labour` FOREIGN KEY (`labour_id`) REFERENCES `labours` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=14 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `labour_payments`
--

LOCK TABLES `labour_payments` WRITE;
/*!40000 ALTER TABLE `labour_payments` DISABLE KEYS */;
INSERT INTO `labour_payments` VALUES (4,'LPY-004','2026-12-15',5,300.00,'Cash','','2026-12-15',NULL,'Wage payment for meghana','2026-12-14 22:59:13',NULL,NULL),(7,'LPY-007','2026-12-15',3,900.00,'Cash','','2026-12-15',NULL,'Wage payment for ggggggg','2026-12-14 23:02:04',NULL,NULL),(11,'LPY-011','2026-12-15',7,9000.00,'Cash','',NULL,NULL,'Wage payment for ggggggg','2026-12-14 23:30:06',NULL,NULL),(12,'LPY-012','2026-12-15',5,1300.00,'Cash','','2026-12-15','2026-12-16','Wage payment for meghana','2026-12-15 00:50:00',NULL,NULL),(13,'LPY-013','2026-12-15',5,72000.00,'Cash','',NULL,NULL,'Wage payment for meghana','2026-12-15 03:46:16',6,NULL);
/*!40000 ALTER TABLE `labour_payments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `labour_work_types`
--

DROP TABLE IF EXISTS `labour_work_types`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `labour_work_types` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `work_type_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `default_rate` decimal(10,2) NOT NULL DEFAULT '450.00',
  `unit` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Day',
  `description` text COLLATE utf8mb4_unicode_ci,
  `status` enum('Active','Inactive') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Active',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `owner_user_id` int DEFAULT NULL,
  `tenant_id` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `labour_work_types`
--

LOCK TABLES `labour_work_types` WRITE;
/*!40000 ALTER TABLE `labour_work_types` DISABLE KEYS */;
INSERT INTO `labour_work_types` VALUES (2,'LWT-002','Planting',450.00,'Day','Seed sowing, nursery transplantation, and dibbling','Active','2026-11-17 07:13:22',NULL,NULL),(3,'LWT-003','Weeding',400.00,'Day','Manual inter-cultivation and unwanted weed removal','Active','2026-11-17 07:13:22',NULL,NULL),(4,'LWT-004','Spraying',550.00,'Day','Foliar nutrition, biological and pesticide application','Active','2026-11-17 07:13:22',NULL,NULL),(5,'LWT-005','Harvesting',500.00,'Day','Crop cutting, picking, sorting, and field gathering','Active','2026-11-17 07:13:22',NULL,NULL),(6,'LWT-006','Loading',450.00,'Day','Loading farm produce and harvested sacks onto tractor/trucks','Active','2026-11-17 07:13:22',NULL,NULL),(7,'LWT-007','Unloading',450.00,'Day','Unloading fertilizer bags, seed trays, or inputs','Active','2026-11-17 07:13:22',NULL,NULL),(8,'LWT-008','seeding',501.00,'Day','','Active','2026-12-14 23:05:41',NULL,NULL);
/*!40000 ALTER TABLE `labour_work_types` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `labours`
--

DROP TABLE IF EXISTS `labours`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `labours` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `labour_code` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `labour_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `mobile` varchar(15) COLLATE utf8mb4_unicode_ci NOT NULL,
  `gender` enum('Male','Female','Other') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Male',
  `village` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `daily_rate` decimal(10,2) NOT NULL DEFAULT '400.00',
  `status` enum('Active','Inactive') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Active',
  `photo` longtext COLLATE utf8mb4_unicode_ci,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `owner_user_id` int DEFAULT NULL,
  `tenant_id` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `labour_code` (`labour_code`),
  KEY `idx_labours_code` (`labour_code`)
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `labours`
--

LOCK TABLES `labours` WRITE;
/*!40000 ALTER TABLE `labours` DISABLE KEYS */;
INSERT INTO `labours` VALUES (1,'LBR-001','Mallaiah Goud','9849123401','Male','Kankipadu',450.00,'Active',NULL,'Experienced in tractor driving & land preparation','2026-11-17 07:13:22','2026-11-17 07:13:22',NULL,NULL),(2,'LBR-002','Lakshmi Devi','9849123402','Female','Penamaluru',400.00,'Active',NULL,'Specialized in nursery transplanting and weeding','2026-11-17 07:13:22','2026-11-17 07:13:22',NULL,NULL),(3,'LBR-003','Venkatesh Naidu','9849123403','Male','Tadikonda',500.00,'Active',NULL,'Experienced knapsack sprayer and irrigation technician','2026-11-17 07:13:22','2026-11-17 07:13:22',NULL,NULL),(4,'LBR-004','Parvathamma B.','9849123404','Female','Kankipadu',400.00,'Active',NULL,'Fast picker for chilli and tomato harvests','2026-11-17 07:13:22','2026-11-17 07:13:22',NULL,NULL),(5,'LBR-005','meghana','1234567890','Female','werghjkjhgf',800.00,'Active','data:image/jpeg;base64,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','','2026-12-14 22:45:13','2026-12-14 23:03:36',NULL,NULL),(7,'LBR-007','ggggggg','2345677645','Male','rtyhgf',450.00,'Active','','','2026-12-14 22:50:04',NULL,NULL,NULL);
/*!40000 ALTER TABLE `labours` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `loan_disbursements`
--

DROP TABLE IF EXISTS `loan_disbursements`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `loan_disbursements` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `LoanId` int NOT NULL,
  `DisbursementNo` varchar(50) NOT NULL,
  `DisbursementDate` datetime NOT NULL,
  `DisbursedAmount` decimal(18,2) NOT NULL,
  `BankAccount` varchar(150) DEFAULT NULL,
  `ReferenceNo` varchar(100) DEFAULT NULL,
  `Remarks` varchar(500) DEFAULT NULL,
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `BankAccountId` int DEFAULT NULL,
  `CashAccountId` int DEFAULT NULL,
  PRIMARY KEY (`Id`),
  UNIQUE KEY `UX_loan_disbursements_DisbursementNo` (`DisbursementNo`),
  KEY `IX_loan_disbursements_LoanId` (`LoanId`),
  CONSTRAINT `FK_loan_disbursements_loans` FOREIGN KEY (`LoanId`) REFERENCES `loans` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `loan_disbursements`
--

LOCK TABLES `loan_disbursements` WRITE;
/*!40000 ALTER TABLE `loan_disbursements` DISABLE KEYS */;
INSERT INTO `loan_disbursements` VALUES (1,1,'DSB-2026-001','2026-11-20 00:00:00',100000.00,'State Bank of India','INITIAL-SANCTION-DISBURSAL','Initial loan disbursement','2026-11-20 10:17:50',NULL,NULL);
/*!40000 ALTER TABLE `loan_disbursements` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `loan_documents`
--

DROP TABLE IF EXISTS `loan_documents`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `loan_documents` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `LoanId` int NOT NULL,
  `DocumentName` varchar(200) NOT NULL,
  `DocumentType` varchar(100) NOT NULL,
  `FileUrl` varchar(500) NOT NULL,
  `UploadedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`Id`),
  KEY `IX_loan_documents_LoanId` (`LoanId`),
  CONSTRAINT `FK_loan_documents_loans` FOREIGN KEY (`LoanId`) REFERENCES `loans` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `loan_documents`
--

LOCK TABLES `loan_documents` WRITE;
/*!40000 ALTER TABLE `loan_documents` DISABLE KEYS */;
/*!40000 ALTER TABLE `loan_documents` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `loan_installments`
--

DROP TABLE IF EXISTS `loan_installments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `loan_installments` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `LoanId` int NOT NULL,
  `InstallmentNumber` int NOT NULL,
  `DueDate` datetime NOT NULL,
  `OpeningPrincipal` decimal(18,2) NOT NULL,
  `PrincipalAmount` decimal(18,2) NOT NULL,
  `InterestAmount` decimal(18,2) NOT NULL,
  `EmiAmount` decimal(18,2) NOT NULL,
  `PaidAmount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `RemainingAmount` decimal(18,2) NOT NULL,
  `ClosingPrincipal` decimal(18,2) NOT NULL,
  `Status` varchar(30) NOT NULL DEFAULT 'Pending',
  `PaidDate` datetime DEFAULT NULL,
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`Id`),
  KEY `IX_loan_installments_LoanId` (`LoanId`),
  KEY `IX_loan_installments_DueDate` (`DueDate`),
  KEY `IX_loan_installments_Status` (`Status`),
  CONSTRAINT `FK_loan_installments_loans` FOREIGN KEY (`LoanId`) REFERENCES `loans` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `loan_installments`
--

LOCK TABLES `loan_installments` WRITE;
/*!40000 ALTER TABLE `loan_installments` DISABLE KEYS */;
INSERT INTO `loan_installments` VALUES (1,1,1,'2026-12-20 00:00:00',100000.00,8069.34,583.33,8652.67,8652.67,0.00,91930.66,'Paid','2026-11-20 00:00:00','2026-11-20 10:17:50'),(2,1,2,'2027-01-20 00:00:00',91930.66,8116.41,536.26,8652.67,0.00,8652.67,83814.25,'Pending',NULL,'2026-11-20 10:17:50'),(3,1,3,'2027-02-20 00:00:00',83814.25,8163.75,488.92,8652.67,0.00,8652.67,75650.50,'Pending',NULL,'2026-11-20 10:17:50'),(4,1,4,'2027-03-20 00:00:00',75650.50,8211.38,441.29,8652.67,0.00,8652.67,67439.12,'Pending',NULL,'2026-11-20 10:17:50'),(5,1,5,'2027-04-20 00:00:00',67439.12,8259.28,393.39,8652.67,0.00,8652.67,59179.84,'Pending',NULL,'2026-11-20 10:17:50'),(6,1,6,'2027-05-20 00:00:00',59179.84,8307.45,345.22,8652.67,0.00,8652.67,50872.39,'Pending',NULL,'2026-11-20 10:17:50'),(7,1,7,'2027-06-20 00:00:00',50872.39,8355.91,296.76,8652.67,0.00,8652.67,42516.48,'Pending',NULL,'2026-11-20 10:17:50'),(8,1,8,'2027-07-20 00:00:00',42516.48,8404.66,248.01,8652.67,0.00,8652.67,34111.82,'Pending',NULL,'2026-11-20 10:17:50'),(9,1,9,'2027-08-20 00:00:00',34111.82,8453.68,198.99,8652.67,0.00,8652.67,25658.14,'Pending',NULL,'2026-11-20 10:17:50'),(10,1,10,'2027-09-20 00:00:00',25658.14,8503.00,149.67,8652.67,0.00,8652.67,17155.14,'Pending',NULL,'2026-11-20 10:17:50'),(11,1,11,'2027-10-20 00:00:00',17155.14,8552.60,100.07,8652.67,0.00,8652.67,8602.54,'Pending',NULL,'2026-11-20 10:17:50'),(12,1,12,'2027-11-20 00:00:00',8602.54,8602.54,50.18,8652.72,0.00,8652.72,0.00,'Pending',NULL,'2026-11-20 10:17:50');
/*!40000 ALTER TABLE `loan_installments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `loan_payments`
--

DROP TABLE IF EXISTS `loan_payments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `loan_payments` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `LoanId` int NOT NULL,
  `VoucherNo` varchar(50) NOT NULL,
  `PaymentDate` datetime NOT NULL,
  `InstallmentNumber` int DEFAULT NULL,
  `Principal` decimal(18,2) NOT NULL,
  `Interest` decimal(18,2) NOT NULL,
  `Penalty` decimal(18,2) NOT NULL DEFAULT '0.00',
  `TotalPayment` decimal(18,2) NOT NULL,
  `PaymentMode` varchar(50) NOT NULL,
  `ReferenceNo` varchar(100) DEFAULT NULL,
  `Remarks` varchar(500) DEFAULT NULL,
  `PaymentType` varchar(50) NOT NULL DEFAULT 'Regular EMI',
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `BankAccountId` int DEFAULT NULL,
  `CashAccountId` int DEFAULT NULL,
  PRIMARY KEY (`Id`),
  UNIQUE KEY `UX_loan_payments_VoucherNo` (`VoucherNo`),
  KEY `IX_loan_payments_LoanId` (`LoanId`),
  KEY `IX_loan_payments_PaymentDate` (`PaymentDate`),
  CONSTRAINT `FK_loan_payments_loans` FOREIGN KEY (`LoanId`) REFERENCES `loans` (`Id`) ON DELETE RESTRICT
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `loan_payments`
--

LOCK TABLES `loan_payments` WRITE;
/*!40000 ALTER TABLE `loan_payments` DISABLE KEYS */;
INSERT INTO `loan_payments` VALUES (1,1,'VCH-LN-TEST-001','2026-11-20 00:00:00',1,8069.34,583.33,0.00,8652.67,'Bank Transfer / NEFT / RTGS','UTR12345678','Installment 1 paid','Regular EMI','2026-11-20 10:21:41',NULL,NULL);
/*!40000 ALTER TABLE `loan_payments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `loans`
--

DROP TABLE IF EXISTS `loans`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `loans` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `LoanNo` varchar(50) NOT NULL,
  `LoanAccountNo` varchar(100) DEFAULT NULL,
  `BankLender` varchar(150) NOT NULL,
  `LoanType` varchar(100) NOT NULL,
  `LoanPurpose` varchar(500) DEFAULT NULL,
  `SanctionAmount` decimal(18,2) NOT NULL,
  `DisbursedAmount` decimal(18,2) NOT NULL,
  `OutstandingPrincipal` decimal(18,2) NOT NULL,
  `InterestRate` decimal(5,2) NOT NULL,
  `InterestType` varchar(20) NOT NULL DEFAULT 'Fixed',
  `TenureMonths` int NOT NULL DEFAULT '12',
  `RepaymentFrequency` varchar(30) NOT NULL DEFAULT 'Monthly',
  `EmiAmount` decimal(18,2) NOT NULL,
  `StartDate` datetime NOT NULL,
  `EndDate` datetime NOT NULL,
  `NextEmiDueDate` datetime DEFAULT NULL,
  `ProcessingFees` decimal(18,2) NOT NULL DEFAULT '0.00',
  `Status` varchar(30) NOT NULL DEFAULT 'Active',
  `Remarks` varchar(500) DEFAULT NULL,
  `ClosedDate` datetime DEFAULT NULL,
  `ClosureCertificateUrl` varchar(500) DEFAULT NULL,
  `ClosureRemarks` varchar(500) DEFAULT NULL,
  `FarmerId` int DEFAULT NULL,
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `UpdatedAt` datetime DEFAULT NULL,
  `OwnerUserId` int DEFAULT NULL,
  `TenantId` varchar(64) DEFAULT NULL,
  `RowVersion` int NOT NULL DEFAULT '1',
  `IsDeleted` tinyint(1) NOT NULL DEFAULT '0',
  `DeletedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`Id`),
  UNIQUE KEY `UX_loans_LoanNo` (`LoanNo`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `loans`
--

LOCK TABLES `loans` WRITE;
/*!40000 ALTER TABLE `loans` DISABLE KEYS */;
INSERT INTO `loans` VALUES (1,'TEST-LN-001',NULL,'State Bank of India','Crop Loan',NULL,100000.00,100000.00,91930.66,7.00,'Fixed',12,'Monthly',8652.67,'2026-11-20 00:00:00','2027-11-20 00:00:00','2027-01-20 00:00:00',0.00,'Active',NULL,NULL,NULL,NULL,NULL,'2026-11-20 10:17:50','2026-11-20 10:21:41',NULL,NULL,1,0,NULL);
/*!40000 ALTER TABLE `loans` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `login_history`
--

DROP TABLE IF EXISTS `login_history`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `login_history` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `UserId` int DEFAULT NULL,
  `Email` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Identifier` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `LoginAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `Status` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Success',
  `IpAddress` varchar(60) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `UserAgent` varchar(300) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `RememberMe` tinyint(1) NOT NULL DEFAULT '0',
  `FailureReason` varchar(250) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`Id`),
  KEY `fk_login_history_user` (`UserId`),
  CONSTRAINT `fk_login_history_user` FOREIGN KEY (`UserId`) REFERENCES `users` (`Id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=308 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `login_history`
--

LOCK TABLES `login_history` WRITE;
/*!40000 ALTER TABLE `login_history` DISABLE KEYS */;
INSERT INTO `login_history` VALUES (1,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-17 09:43:37','Success','::1','Mozilla/5.0 (Windows NT; Windows NT 10.0; en-US) WindowsPowerShell/5.1.26100.9818',0,NULL),(2,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-17 10:38:28','Success','::1','Mozilla/5.0 (Windows NT; Windows NT 10.0; en-US) WindowsPowerShell/5.1.26100.9818',0,NULL),(3,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-17 10:44:44','Success','::1','Mozilla/5.0 (Windows NT; Windows NT 10.0; en-US) WindowsPowerShell/5.1.26100.9818',0,NULL),(4,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-17 11:36:51','Success','::1','Mozilla/5.0 (Windows NT; Windows NT 10.0; en-US) WindowsPowerShell/5.1.26100.9818',0,NULL),(5,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-17 11:37:34','Success','::1','Mozilla/5.0 (Windows NT; Windows NT 10.0; en-US) WindowsPowerShell/5.1.26100.9818',0,NULL),(6,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-17 11:39:10','Success','183.82.2.138','Mozilla/5.0 (Windows NT; Windows NT 10.0; en-US) WindowsPowerShell/5.1.26100.9818',0,NULL),(7,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-17 11:39:43','Success','183.82.2.138','Mozilla/5.0 (Windows NT; Windows NT 10.0; en-US) WindowsPowerShell/5.1.26100.9818',0,NULL),(8,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-17 11:56:43','Success','183.82.2.138','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(9,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-17 12:06:09','Success','183.82.2.138','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(10,NULL,'niranjanvechalapu9398@gmail.com','niranjanvechalapu9398@gmail.com','2026-11-17 12:22:03','Failed','223.230.3.62','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'User not found with provided Email/Mobile.'),(11,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-17 12:22:27','Success','223.230.3.62','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(12,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-17 12:23:07','Success','183.82.2.138','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(13,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-17 12:24:13','Success','223.230.3.62','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(14,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-17 12:24:24','Success','223.230.3.62','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(15,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-17 12:35:51','Success','183.82.2.138','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(16,NULL,'abhiram@gmail.com','abhiram@gmail.com','2026-11-17 12:43:54','Failed','223.230.3.62','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'User not found with provided Email/Mobile.'),(17,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-18 05:00:51','Success','::1','Mozilla/5.0 (Windows NT; Windows NT 10.0; en-US) WindowsPowerShell/5.1.26100.9818',0,NULL),(18,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-18 05:07:41','Success','38.254.175.114','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(19,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-18 05:19:39','Success','38.254.175.114','node',0,NULL),(20,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-18 05:39:50','Success','38.254.175.114','node',0,NULL),(21,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-18 05:53:24','Success','2409:4091:805a:4402:59d2:ab35:3e55:e923','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(22,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-18 06:09:56','Success','2401:4900:8f69:9239:3db5:ec7b:2329:37b3','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(23,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-18 06:54:13','Success','110.235.224.125','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(24,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-18 07:01:18','Success','175.101.67.210','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(25,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-18 07:07:47','Success','110.235.236.3','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(26,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-18 07:09:20','Success','38.254.175.114','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(27,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-18 09:03:07','Success','::1','node',0,NULL),(28,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-18 09:04:10','Success','60.243.219.36','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(29,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-18 09:11:01','Success','38.254.175.114','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(30,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-18 09:58:15','Success','2401:4900:92e4:9691:c45b:b820:8ea6:73fa','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(31,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-18 10:01:13','Success','106.192.11.131','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(32,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-18 10:03:55','Success','60.243.219.36','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(33,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-18 11:18:26','Success','38.254.175.114','node',0,NULL),(34,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-18 11:19:56','Success','38.254.175.114','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(35,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-18 11:43:58','Success','110.235.236.3','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(36,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-18 11:45:30','Success','110.235.236.3','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(37,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-18 12:43:29','Success','60.243.219.36','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(38,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 04:07:45','Success','38.254.175.114','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(39,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 04:22:35','Success','2401:4900:cbc9:210e:f4b2:ce9f:84f3:e1c9','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(40,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 05:38:37','Success','49.238.33.30','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(41,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 06:04:16','Success','38.254.175.114','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(42,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 06:04:55','Success','38.254.175.114','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(43,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 06:07:26','Success','38.254.175.114','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(44,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 06:53:44','Success','38.254.175.114','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(45,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 06:56:39','Failed','38.254.175.114','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,'Invalid password provided.'),(46,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 06:56:57','Success','38.254.175.114','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(47,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 06:57:48','Success','110.235.236.3','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(48,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 06:57:51','Success','2401:4900:cbdc:aea6:bd39:e2e0:9944:c5a4','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(49,NULL,'meghana@agriman.com','meghana@agriman.com','2026-11-19 10:11:06','Failed','2401:4900:cbdc:aea6:bd39:e2e0:9944:c5a4','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.7977.167 Safari/537.36 Antigravity/2.32.1',1,'User not found with provided Email/Mobile.'),(50,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 10:55:40','Success','38.254.175.114','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(51,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 10:56:17','Success','2409:4091:805a:4402:a926:40f4:3dce:b9a3','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(52,NULL,'admin@gmail.com','admin@gmail.com','2026-11-19 11:13:01','Failed','60.243.219.36','curl/8.22.0',1,'User not found with provided Email/Mobile.'),(53,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 11:15:09','Success','2409:40f0:36:1abe:55a2:ca4:d023:bf7c','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(54,NULL,'arjun.mehta@agriman.in','arjun.mehta@agriman.in','2026-11-19 11:24:14','Failed','60.243.219.36','curl/8.22.0',1,'User not found with provided Email/Mobile.'),(55,NULL,'arjun.mehta@agriman.in','arjun.mehta@agriman.in','2026-11-19 11:24:33','Failed','60.243.219.36','curl/8.22.0',1,'User not found with provided Email/Mobile.'),(56,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 11:28:12','Success','2409:4091:805a:4402:a926:40f4:3dce:b9a3','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(57,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 11:28:18','Success','2401:4900:8f69:9239:5569:d50d:f35d:42ac','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(58,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 11:29:10','Success','2401:4900:8f69:9239:5569:d50d:f35d:42ac','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(59,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 11:35:52','Failed','60.243.219.36','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(60,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 11:35:58','Failed','60.243.219.36','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(61,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 11:41:53','Failed','60.243.219.36','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(62,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 11:41:59','Failed','60.243.219.36','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(63,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 11:42:00','Failed','60.243.219.36','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(64,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 11:42:01','Failed','60.243.219.36','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(65,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 11:42:02','Failed','60.243.219.36','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(66,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 11:42:02','Failed','60.243.219.36','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(67,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 11:42:04','Failed','60.243.219.36','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(68,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 12:43:33','Failed','60.243.219.36','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(69,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 12:45:58','Failed','60.243.219.36','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(70,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 12:46:00','Failed','60.243.219.36','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(71,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 12:46:03','Failed','60.243.219.36','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(72,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 12:46:27','Failed','60.243.219.36','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(73,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 12:46:30','Failed','60.243.219.36','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(74,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 12:46:59','Success','60.243.219.36','curl/8.22.0',1,NULL),(75,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 12:49:31','Failed','60.243.219.36','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(76,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 12:51:12','Failed','60.243.219.36','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(77,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 12:54:00','Failed','60.243.219.36','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(78,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 12:59:39','Success','60.243.219.36','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(79,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 13:00:29','Success','60.243.219.36','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(80,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 13:02:54','Success','60.243.219.36','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(81,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 13:04:48','Success','60.243.219.36','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(82,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 15:09:39','Success','38.254.175.114','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(83,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-19 16:12:15','Success','2401:9640:7000:bcd9:5d6c:fa8b:d441:1dcb','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(84,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-20 03:40:09','Success','2401:4900:4fc5:c176:a55e:34:47e3:a941','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(85,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-20 03:47:20','Success','::1','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(86,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-20 03:59:58','Success','::1','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(87,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-20 04:19:53','Success','::1','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(88,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-20 04:21:05','Success','::1','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(89,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-20 04:26:22','Success','::1','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(90,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-20 04:47:55','Success','::1','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(91,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-20 05:00:37','Success','::1','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(92,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-20 05:07:51','Success','2409:4091:805a:4402:a926:40f4:3dce:b9a3','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(93,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-20 05:08:09','Success','2409:4091:805a:4402:a926:40f4:3dce:b9a3','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(94,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-23 03:36:59','Success','38.254.175.76','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(95,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-23 04:38:15','Success','2401:4900:8f68:6b2a:216b:4291:ecb3:9907','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(96,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-23 05:19:56','Success','38.254.175.76','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(97,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-23 07:06:25','Success','2401:4900:8f68:6b2a:216b:4291:ecb3:9907','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(98,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-23 09:33:10','Success','110.235.224.8','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(99,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-23 10:31:09','Success','110.235.224.8','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(100,NULL,'niranjanvechalapu9398@gmail.com','niranjanvechalapu9398@gmail.com','2026-11-23 12:07:44','Failed','2401:4900:8f68:6b2a:216b:4291:ecb3:9907','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'User not found with provided Email/Mobile.'),(101,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-23 12:09:02','Success','2401:4900:8f68:6b2a:216b:4291:ecb3:9907','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(102,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-24 05:20:54','Success','2409:4091:805a:4402:bce9:58fa:7578:7049','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(103,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-24 05:21:35','Success','2409:4091:805a:4402:bce9:58fa:7578:7049','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(104,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-24 05:22:02','Success','2409:4091:805a:4402:bce9:58fa:7578:7049','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(105,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-24 07:03:20','Success','2409:4091:805a:4402:9c64:2032:fa87:3946','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(106,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-24 09:02:53','Success','38.254.175.76','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36 Edg/157.0.0.0',1,NULL),(107,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-24 12:30:27','Success','2401:4900:60e1:4e8f:ed5f:89e7:ff24:7328','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(108,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-25 04:15:59','Success','223.236.131.111','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(109,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-25 04:16:05','Success','223.236.131.111','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(110,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-25 04:17:48','Success','223.236.131.111','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(111,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-25 05:36:01','Success','223.236.131.111','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(112,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-25 08:26:00','Success','::1','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(113,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-25 08:53:27','Success','223.236.131.111','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(114,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-25 11:36:38','Success','223.236.131.111','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(115,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-25 11:37:25','Success','223.236.131.111','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(116,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-26 04:27:01','Success','38.254.175.80','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(117,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-26 05:51:47','Success','115.98.22.46','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(118,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-26 06:51:23','Success','2401:4900:6599:1447:d487:5ded:b805:2394','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(119,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-26 11:11:42','Success','38.254.175.80','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(120,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-27 03:42:38','Success','38.254.175.93','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(121,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-27 07:28:58','Success','38.254.175.204','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(122,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-11-27 07:29:30','Success','182.70.185.159','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(123,NULL,'arjun.mehta@agriman.in','arjun.mehta@agriman.in','2026-12-01 04:57:55','Failed','171.61.236.195','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'User not found with provided Email/Mobile.'),(124,NULL,'abhiram@gmail.com','abhiram@gmail.com','2026-12-01 04:58:00','Failed','171.61.236.195','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'User not found with provided Email/Mobile.'),(125,NULL,'gpratap922@gmail.com','gpratap922@gmail.com','2026-12-01 05:05:02','Failed','171.61.236.195','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'User not found with provided Email/Mobile.'),(126,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-01 05:05:55','Success','171.61.236.195','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(127,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-01 05:17:00','Failed','2409:40f0:19:1ba8:2538:4b37:e47:32e6','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(128,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-01 05:17:03','Failed','2409:40f0:19:1ba8:2538:4b37:e47:32e6','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(129,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-01 05:22:53','Failed','2409:40f0:19:1ba8:2538:4b37:e47:32e6','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(130,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-01 05:22:56','Failed','2409:40f0:19:1ba8:2538:4b37:e47:32e6','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(131,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-01 05:22:58','Failed','2409:40f0:19:1ba8:2538:4b37:e47:32e6','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(132,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-01 05:23:01','Failed','2409:40f0:19:1ba8:2538:4b37:e47:32e6','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(133,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-01 05:23:05','Failed','2409:40f0:19:1ba8:2538:4b37:e47:32e6','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(134,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-01 05:23:09','Failed','2409:40f0:19:1ba8:2538:4b37:e47:32e6','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(135,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-01 05:23:11','Failed','2409:40f0:19:1ba8:2538:4b37:e47:32e6','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(136,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-01 05:23:12','Failed','2409:40f0:19:1ba8:2538:4b37:e47:32e6','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(137,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-01 05:23:13','Failed','2409:40f0:19:1ba8:2538:4b37:e47:32e6','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(138,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-01 05:23:14','Failed','2409:40f0:19:1ba8:2538:4b37:e47:32e6','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(139,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-01 05:24:23','Failed','2409:40f0:19:1ba8:2538:4b37:e47:32e6','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(140,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-01 05:29:32','Failed','2409:40f0:19:1ba8:2538:4b37:e47:32e6','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(141,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-01 05:40:00','Success','171.61.236.195','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(142,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-01 05:40:10','Failed','2409:40f0:19:1ba8:2538:4b37:e47:32e6','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(143,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-01 05:46:45','Failed','2409:40f0:19:1ba8:2538:4b37:e47:32e6','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(144,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-01 05:46:47','Failed','2409:40f0:19:1ba8:2538:4b37:e47:32e6','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(145,NULL,NULL,'string','2026-12-01 06:38:57','Failed','171.61.236.195','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,'User not found with provided Email/Mobile.'),(146,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-01 06:41:29','Success','38.254.175.204','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(147,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-01 06:42:50','Success','171.61.236.195','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',0,NULL),(148,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-01 06:46:50','Success','171.61.236.195','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(149,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-01 07:39:58','Failed','2409:40f0:19:1ba8:d4a9:68f4:9edd:7367','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(150,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-01 07:40:00','Failed','2409:40f0:19:1ba8:d4a9:68f4:9edd:7367','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,'Invalid password provided.'),(151,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-01 07:45:11','Success','2409:40f0:19:1ba8:d4a9:68f4:9edd:7367','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',1,NULL),(152,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-01 08:13:13','Success','38.254.175.204','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(153,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-01 08:45:16','Success','38.254.175.204','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(154,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-02 03:50:21','Success','127.0.0.1','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(155,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-02 03:54:56','Success','::1','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(156,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-02 05:20:05','Success','::1','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(157,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-02 05:22:50','Success','::1','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(158,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-02 06:01:26','Success','60.243.162.130','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(159,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 03:29:35','Success','::1','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(160,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 06:04:39','Success','::1','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(161,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 07:19:59','Success','::1','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(162,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 08:43:26','Success','60.243.162.130','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(163,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 08:47:57','Success','110.235.236.94','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(164,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 08:59:12','Success','::1','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(165,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 09:08:33','Failed','2401:4900:8f69:508d:5ce9:9d2f:ec5b:e2e5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(166,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 09:08:34','Failed','2401:4900:8f69:508d:5ce9:9d2f:ec5b:e2e5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(167,NULL,'gprathap92@gmail.com','gprathap92@gmail.com','2026-12-03 09:08:39','Failed','2401:4900:8f69:508d:5ce9:9d2f:ec5b:e2e5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'User not found with provided Email/Mobile.'),(168,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 09:08:41','Failed','2401:4900:8f69:508d:5ce9:9d2f:ec5b:e2e5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(169,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 09:08:42','Failed','2401:4900:8f69:508d:5ce9:9d2f:ec5b:e2e5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(170,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 09:08:51','Failed','2401:4900:8f69:508d:5ce9:9d2f:ec5b:e2e5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(171,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 09:10:49','Failed','2401:4900:8f69:508d:5ce9:9d2f:ec5b:e2e5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(172,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 09:11:17','Failed','2401:4900:8f69:508d:5ce9:9d2f:ec5b:e2e5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(173,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 09:11:19','Failed','2401:4900:8f69:508d:5ce9:9d2f:ec5b:e2e5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(174,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 09:11:22','Failed','2401:4900:8f69:508d:5ce9:9d2f:ec5b:e2e5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(175,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 09:11:23','Failed','2401:4900:8f69:508d:5ce9:9d2f:ec5b:e2e5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(176,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 09:12:48','Failed','2401:4900:8f69:508d:5ce9:9d2f:ec5b:e2e5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(177,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 09:12:49','Failed','2401:4900:8f69:508d:5ce9:9d2f:ec5b:e2e5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(178,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 09:12:50','Failed','2401:4900:8f69:508d:5ce9:9d2f:ec5b:e2e5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(179,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 09:12:51','Failed','2401:4900:8f69:508d:5ce9:9d2f:ec5b:e2e5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(180,NULL,'invalid@example.com','invalid@example.com','2026-12-03 09:14:28','Failed','175.101.92.214','node',1,'User not found with provided Email/Mobile.'),(181,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 09:20:40','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(182,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 09:23:48','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(183,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 09:24:36','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(184,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 09:25:02','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(185,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 09:31:45','Success','::1','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(186,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 09:32:13','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(187,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 09:32:21','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(188,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 09:34:21','Success','2401:4900:8f69:508d:5ce9:9d2f:ec5b:e2e5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(189,NULL,'invalid@example.com','invalid@example.com','2026-12-03 09:37:58','Failed','175.101.92.214','node',1,'User not found with provided Email/Mobile.'),(190,NULL,'invalid@example.com','invalid@example.com','2026-12-03 09:38:06','Failed','175.101.92.214','node',1,'User not found with provided Email/Mobile.'),(191,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 09:38:52','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(192,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 09:38:54','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(193,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 09:40:12','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(194,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 09:41:05','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(195,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 09:44:43','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(196,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 09:48:48','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(197,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:01:21','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(198,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:01:22','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(199,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:13:42','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(200,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:13:45','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(201,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:13:49','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(202,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:14:13','Success','::1','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(203,NULL,'abhiram@gmail.com','abhiram@gmail.com','2026-12-03 10:14:18','Failed','110.235.224.143','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'User not found with provided Email/Mobile.'),(204,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:15:33','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(205,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:15:35','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(206,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:22:28','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(207,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:22:29','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(208,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:26:55','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(209,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:26:57','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(210,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:36:09','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.7977.167 Safari/537.36 Antigravity/2.32.1',1,'Invalid password provided.'),(211,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:36:15','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.7977.167 Safari/537.36 Antigravity/2.32.1',1,'Invalid password provided.'),(212,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:38:07','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.7977.167 Safari/537.36 Antigravity/2.32.1',1,'Invalid password provided.'),(213,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:38:10','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.7977.167 Safari/537.36 Antigravity/2.32.1',1,'Invalid password provided.'),(214,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:43:40','Success','::1','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(215,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:46:10','Failed','110.235.224.143','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(216,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:46:23','Success','110.235.224.143','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(217,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:47:44','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(218,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:47:46','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(219,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:48:19','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(220,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:48:21','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(221,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:48:36','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.7977.167 Safari/537.36 Antigravity/2.32.1',1,'Invalid password provided.'),(222,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:51:17','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(223,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:51:20','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(224,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:55:12','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(225,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:57:19','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(226,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:57:34','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(227,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:57:37','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(228,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:59:07','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.7977.167 Safari/537.36 Antigravity/2.32.1',1,'Invalid password provided.'),(229,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:59:17','Success','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.7977.167 Safari/537.36 Antigravity/2.32.1',1,NULL),(230,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 10:59:28','Failed','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(231,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 11:00:24','Success','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(235,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-03 11:56:49','Success','175.101.92.214','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(236,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-04 05:04:52','Success','127.0.0.1','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(237,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-04 05:58:17','Success','2401:4900:60f4:a299:5ca7:9eef:a206:9bd1','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(238,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-04 06:19:00','Success','2401:4900:97a0:9989:b04f:b0af:fcc5:1045','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(239,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-04 09:49:33','Success','127.0.0.1','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(240,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-04 09:57:32','Success','110.235.236.94','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(241,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-04 09:59:12','Success','175.101.92.242','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(242,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-04 11:27:19','Success','127.0.0.1','Mozilla/5.0 (Windows NT; Windows NT 10.0; en-US) WindowsPowerShell/5.1.26100.10068',0,NULL),(243,8,'secviewer_112721@agriman.in','secviewer_112721@agriman.in','2026-12-04 11:27:24','Success','127.0.0.1','Mozilla/5.0 (Windows NT; Windows NT 10.0; en-US) WindowsPowerShell/5.1.26100.10068',0,NULL),(244,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-07 05:13:44','Success','2401:4900:8f6a:6979:b938:ec25:e51e:588d','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(245,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-07 06:22:44','Success','2401:9640:7000:e390:6510:c876:ee4e:55c7','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(246,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-07 07:01:23','Success','38.254.175.99','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(247,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-07 07:01:54','Success','2409:40f0:10c:6636:9d64:db68:5094:bc5c','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(248,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-08 06:11:56','Success','60.243.162.69','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(249,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-08 09:16:02','Success','2401:4900:96fe:b121:19c2:bb50:c5b:41eb','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.7977.167 Safari/537.36 Antigravity/2.35.2',1,NULL),(250,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-08 12:16:51','Success','60.243.162.69','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(251,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-09 05:03:05','Success','183.82.2.138','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(252,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-09 06:26:05','Success','2401:4900:62d3:a406:64f2:afbc:3169:447c','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(253,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-09 06:55:54','Success','2409:40f0:6:c2da:fc57:be72:1f95:47a5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(254,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-09 07:08:51','Success','2409:40f0:6:c2da:cc34:2e2d:e63a:bc4c','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(255,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-09 07:11:20','Success','2409:40f0:6:c2da:cc34:2e2d:e63a:bc4c','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(256,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-09 07:15:32','Success','2409:40f0:6:c2da:cc34:2e2d:e63a:bc4c','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(257,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-09 07:22:40','Success','2409:40f0:6:c2da:cc34:2e2d:e63a:bc4c','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(258,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-09 07:32:02','Success','2409:40f0:6:c2da:cc34:2e2d:e63a:bc4c','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(259,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-09 09:12:14','Success','183.82.2.138','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(260,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-09 09:13:27','Success','183.82.2.138','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(261,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-09 09:14:34','Success','183.82.2.138','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(262,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-09 09:14:40','Success','183.82.2.138','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(263,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-09 09:14:48','Success','183.82.2.138','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(264,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-09 09:15:01','Success','183.82.2.138','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(265,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-09 09:16:44','Success','183.82.2.138','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(266,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-09 09:19:16','Success','183.82.2.138','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(267,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-09 09:21:18','Success','183.82.2.138','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(268,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-10 06:05:58','Success','38.254.175.113','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(269,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-10 06:06:10','Success','38.254.175.113','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(270,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-10 06:20:51','Success','2401:4900:97c3:7d55:813a:4f54:430f:a6ae','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36',1,NULL),(271,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-10 06:31:23','Success','2409:40f0:751e:a51:c4c1:2973:f799:1bcf','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(272,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-10 06:43:17','Failed','60.243.162.69','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(273,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-10 06:43:26','Success','60.243.162.69','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(274,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-10 06:50:42','Success','60.243.162.69','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(275,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-10 14:58:41','Success','2401:4900:97e0:983f:e595:39a9:1642:cb62','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36',1,NULL),(276,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-11 03:29:31','Success','38.254.175.134','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(277,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-11 08:56:21','Success','60.243.162.69','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',1,NULL),(278,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-14 05:48:35','Success','2401:4900:9351:f289:ddf0:931a:9f10:9b80','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36',1,NULL),(279,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-14 06:44:53','Success','2401:4900:8f69:3eaf:c2d:fe8e:e1b4:b1dc','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Code/1.146.0 Chrome/150.0.7871.250 Electron/43.8.6 Safari/537.36',1,NULL),(280,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-14 06:45:43','Success','2401:4900:8f69:3eaf:c2d:fe8e:e1b4:b1dc','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(281,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-15 03:44:29','Success','122.164.238.123','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36',1,NULL),(282,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-15 04:25:41','Success','2401:4900:9771:8cdf:a00a:3975:ce3e:aeb5','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36',1,NULL),(283,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-15 04:30:39','Success','2409:40f0:f:6bce:ac0b:f99d:dbb1:9a7a','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(284,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-15 04:38:49','Success','2409:40f0:f:6bce:ac0b:f99d:dbb1:9a7a','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(285,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-15 04:51:25','Success','122.164.238.123','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(286,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-15 05:10:54','Failed','2409:40f0:101d:4ca0:5cbf:b08:651f:87f7','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,'Invalid password provided.'),(287,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-15 05:11:10','Success','2409:40f0:101d:4ca0:5cbf:b08:651f:87f7','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(288,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-15 05:11:38','Success','2409:40f0:101d:4ca0:5cbf:b08:651f:87f7','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(289,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-15 05:41:14','Success','122.164.238.123','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36 Edg/159.0.0.0',1,NULL),(290,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-15 05:44:52','Success','122.164.238.123','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(291,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-15 05:45:26','Success','122.164.238.123','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(292,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-15 05:48:41','Success','122.164.238.123','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(293,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-15 05:57:52','Success','122.164.238.123','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(294,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-15 06:03:33','Success','122.164.238.123','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(295,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-15 06:06:46','Success','122.164.238.123','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(296,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-15 06:14:00','Success','122.164.238.123','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',1,NULL),(297,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-15 07:17:58','Success','122.164.238.123','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.7977.167 Safari/537.36 Antigravity/2.32.1',1,NULL),(298,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-15 08:46:41','Success','183.82.2.138','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36 Edg/159.0.0.0',1,NULL),(299,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-15 08:57:33','Success','122.164.238.123','Mozilla/5.0 (Windows NT; Windows NT 10.0; en-IN) WindowsPowerShell/5.1.26100.10248',0,NULL),(300,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-15 08:59:08','Success','122.164.238.123','Mozilla/5.0 (Windows NT; Windows NT 10.0; en-IN) WindowsPowerShell/5.1.26100.10248',0,NULL),(301,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-15 09:01:45','Success','127.0.0.1','Mozilla/5.0 (Windows NT; Windows NT 10.0; en-US) WindowsPowerShell/5.1.26100.10248',0,NULL),(302,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-15 09:02:31','Success','122.164.238.123','Mozilla/5.0 (Windows NT; Windows NT 10.0; en-IN) WindowsPowerShell/5.1.26100.10248',0,NULL),(303,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-15 09:06:11','Failed','122.164.238.123','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36',1,'Invalid password provided.'),(304,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-15 09:06:18','Failed','122.164.238.123','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36',1,'Invalid password provided.'),(305,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-15 09:06:31','Success','122.164.238.123','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36',1,NULL),(306,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-15 09:10:41','Success','122.164.238.123','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36',1,NULL),(307,6,'gprathap922@gmail.com','gprathap922@gmail.com','2026-12-15 09:14:15','Success','127.0.0.1','Mozilla/5.0 (Windows NT; Windows NT 10.0; en-US) WindowsPowerShell/5.1.26100.10248',0,NULL);
/*!40000 ALTER TABLE `login_history` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `machinery`
--

DROP TABLE IF EXISTS `machinery`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `machinery` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `MachineName` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `MachineType` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `RegistrationNo` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `PurchaseDate` date DEFAULT NULL,
  `PurchaseCost` decimal(18,2) NOT NULL DEFAULT '0.00',
  `CurrentValue` decimal(18,2) NOT NULL DEFAULT '0.00',
  `FuelType` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Status` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Active',
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `UpdatedAt` datetime DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`Id`),
  KEY `idx_mach_name` (`MachineName`),
  KEY `idx_mach_type` (`MachineType`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `machinery`
--

LOCK TABLES `machinery` WRITE;
/*!40000 ALTER TABLE `machinery` DISABLE KEYS */;
INSERT INTO `machinery` VALUES (1,'Mahindra 575 DI Tractor','Tractor','AP 16 BK 9821','2024-03-15',780000.00,650000.00,'Diesel','Active','2026-11-17 14:46:42',NULL),(2,'Rotavator 6 Feet','Implements','REG-ROTA-002','2024-05-10',125000.00,105000.00,'PTO Driven','Active','2026-11-17 14:46:42',NULL),(3,'Battery Knapsack Sprayer','Sprayer','REG-SPRAY-01','2025-01-20',8500.00,7000.00,'Electric Battery','Active','2026-11-17 14:46:42',NULL),(4,'fdhjkjh','Tractor',',MNBV','2026-11-19',5678965.00,5678965.00,'Diesel','Active','2026-11-19 16:28:54',NULL),(5,'kjhgfdcvb','Tractor','ADSFGHJK','2026-11-20',124567.00,124567.00,'Diesel','Active','2026-11-20 03:48:37',NULL),(6,'Power weeder','Power Weeder','AP10BH1234','2026-11-23',800000.00,59999.00,'Diesel','Under Maintenance','2026-11-23 10:15:34',NULL);
/*!40000 ALTER TABLE `machinery` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `machinery_expense_types`
--

DROP TABLE IF EXISTS `machinery_expense_types`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `machinery_expense_types` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `Code` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Description` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `IsActive` tinyint(1) NOT NULL DEFAULT '1',
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`Id`),
  UNIQUE KEY `Code` (`Code`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `machinery_expense_types`
--

LOCK TABLES `machinery_expense_types` WRITE;
/*!40000 ALTER TABLE `machinery_expense_types` DISABLE KEYS */;
INSERT INTO `machinery_expense_types` VALUES (1,'FUEL','Fuel','Diesel, petrol, electric charging, and lubricants',1,'2026-11-17 14:46:07'),(2,'MAINTENANCE','Maintenance','Scheduled servicing, oil change, filter replacement',1,'2026-11-17 14:46:07'),(3,'REPAIR','Repair & Spare Parts','Breakdown repairs, spare parts, tyres',1,'2026-11-17 14:46:07'),(4,'OPERATOR_WAGES','Operator Wages','Driver and machinery operator daily/monthly wages',1,'2026-11-17 14:46:07'),(5,'INSURANCE','Insurance & Registration','Machinery insurance premiums, permits',1,'2026-11-17 14:46:07'),(6,'OTHER','Other','Miscellaneous machinery operating expenses',1,'2026-11-17 14:46:07');
/*!40000 ALTER TABLE `machinery_expense_types` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `machinery_expenses`
--

DROP TABLE IF EXISTS `machinery_expenses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `machinery_expenses` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `MachineryId` int DEFAULT NULL,
  `MachineName` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `ExpenseType` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Date` date NOT NULL,
  `Amount` decimal(18,2) NOT NULL,
  `Operator` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Remarks` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `UpdatedAt` datetime DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  `FarmerId` int DEFAULT NULL,
  `FarmId` int DEFAULT NULL,
  `FarmName` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `CropId` int DEFAULT NULL,
  `CropName` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`Id`),
  KEY `fk_mach_exp_mach` (`MachineryId`),
  CONSTRAINT `fk_mach_exp_mach` FOREIGN KEY (`MachineryId`) REFERENCES `machinery` (`Id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `machinery_expenses`
--

LOCK TABLES `machinery_expenses` WRITE;
/*!40000 ALTER TABLE `machinery_expenses` DISABLE KEYS */;
/*!40000 ALTER TABLE `machinery_expenses` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `marketprices`
--

DROP TABLE IF EXISTS `marketprices`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `marketprices` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `PriceDate` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `CropName` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `NormalizedCropKey` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Price` decimal(18,2) NOT NULL,
  `Unit` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Quintal',
  `MinPrice` decimal(18,2) DEFAULT NULL,
  `MaxPrice` decimal(18,2) DEFAULT NULL,
  `Market` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `MarketDate` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Source` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Daily Market Rate',
  `IsManualOverride` tinyint(1) NOT NULL DEFAULT '0',
  `RefreshSalt` int NOT NULL DEFAULT '0',
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `UpdatedAt` datetime DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`Id`),
  UNIQUE KEY `ux_market_prices_date_crop` (`PriceDate`,`NormalizedCropKey`),
  KEY `idx_market_prices_date` (`PriceDate`)
) ENGINE=InnoDB AUTO_INCREMENT=32 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `marketprices`
--

LOCK TABLES `marketprices` WRITE;
/*!40000 ALTER TABLE `marketprices` DISABLE KEYS */;
INSERT INTO `marketprices` VALUES (1,'2026-12-09','Paddy (Rice)','paddy (rice)',2250.00,'Quintal',NULL,NULL,'Vijayawada Mandi, AP','','Daily Market Rate',0,1,'2026-12-09 09:32:52','2026-12-09 09:32:53'),(2,'2026-12-09','Cotton','cotton',7130.00,'Quintal',NULL,NULL,'Guntur Cotton Yard, AP','','Daily Market Rate',0,1,'2026-12-09 09:32:52','2026-12-09 09:32:53'),(3,'2026-12-09','Chilli','chilli',16560.00,'Quintal',NULL,NULL,'Guntur Chilli Yard, AP','','Daily Market Rate',0,1,'2026-12-09 09:32:52','2026-12-09 09:32:53'),(4,'2026-12-09','Groundnut','groundnut',6600.00,'Quintal',NULL,NULL,'Kurnool APMC, AP','','Daily Market Rate',0,1,'2026-12-09 09:32:52','2026-12-09 09:32:53'),(5,'2026-12-09','Maize','maize',2140.00,'Quintal',NULL,NULL,'Nizamabad Mandi, TS','','Daily Market Rate',0,1,'2026-12-09 09:32:52','2026-12-09 09:32:53'),(6,'2026-12-09','Tomato','tomato',2500.00,'Quintal',NULL,NULL,'Madanapalle Market, AP','','Daily Market Rate',0,1,'2026-12-09 09:32:52','2026-12-09 09:32:53'),(7,'2026-12-09','Sugarcane','sugarcane',345.00,'Quintal',NULL,NULL,'Mandya Yard, KA','','Daily Market Rate',0,1,'2026-12-09 09:32:52','2026-12-09 09:32:53'),(9,'2026-12-10','Paddy (Rice)','paddy (rice)',2280.00,'Quintal',NULL,NULL,'Vijayawada Mandi, AP','','Daily Market Rate',0,0,'2026-12-10 06:03:44','2026-12-10 06:03:44'),(10,'2026-12-10','Cotton','cotton',7250.00,'Quintal',NULL,NULL,'Guntur Cotton Yard, AP','','Daily Market Rate',0,0,'2026-12-10 06:03:44','2026-12-10 06:03:44'),(11,'2026-12-10','Chilli','chilli',17390.00,'Quintal',NULL,NULL,'Guntur Chilli Yard, AP','','Daily Market Rate',0,0,'2026-12-10 06:03:44','2026-12-10 06:03:44'),(12,'2026-12-10','Groundnut','groundnut',6430.00,'Quintal',NULL,NULL,'Kurnool APMC, AP','','Daily Market Rate',0,0,'2026-12-10 06:03:44','2026-12-10 06:03:44'),(13,'2026-12-10','Maize','maize',2180.00,'Quintal',NULL,NULL,'Nizamabad Mandi, TS','','Daily Market Rate',0,0,'2026-12-10 06:03:44','2026-12-10 06:03:44'),(14,'2026-12-10','Tomato','tomato',2390.00,'Quintal',NULL,NULL,'Madanapalle Market, AP','','Daily Market Rate',0,0,'2026-12-10 06:03:44','2026-12-10 06:03:44'),(15,'2026-12-10','Sugarcane','sugarcane',350.00,'Quintal',NULL,NULL,'Mandya Yard, KA','','Daily Market Rate',0,0,'2026-12-10 06:03:44','2026-12-10 06:03:44'),(16,'2026-12-14','Paddy (Rice)','paddy (rice)',2250.00,'Quintal',NULL,NULL,'Vijayawada Mandi, AP','','Daily Market Rate',0,0,'2026-12-14 12:23:52','2026-12-14 12:23:52'),(17,'2026-12-14','Cotton','cotton',7480.00,'Quintal',NULL,NULL,'Guntur Cotton Yard, AP','','Daily Market Rate',0,0,'2026-12-14 12:23:52','2026-12-14 12:23:52'),(18,'2026-12-14','Chilli','chilli',17700.00,'Quintal',17500.00,18000.00,'Kulai APMC, Dhalai','14/12/2026','AGMARKNET Live',0,0,'2026-12-14 12:23:52','2026-12-14 12:23:52'),(19,'2026-12-14','Groundnut','groundnut',6390.00,'Quintal',NULL,NULL,'Kurnool APMC, AP','','Daily Market Rate',0,0,'2026-12-14 12:23:52','2026-12-14 12:23:52'),(20,'2026-12-14','Maize','maize',2180.00,'Quintal',NULL,NULL,'Nizamabad Mandi, TS','','Daily Market Rate',0,0,'2026-12-14 12:23:52','2026-12-14 12:23:52'),(21,'2026-12-14','Tomato','tomato',2490.00,'Quintal',NULL,NULL,'Madanapalle Market, AP','','Daily Market Rate',0,0,'2026-12-14 12:23:52','2026-12-14 12:23:52'),(22,'2026-12-14','Sugarcane','sugarcane',345.00,'Quintal',NULL,NULL,'Mandya Yard, KA','','Daily Market Rate',0,0,'2026-12-14 12:23:52','2026-12-14 12:23:52'),(25,'2026-12-15','Paddy (Rice)','paddy (rice)',2420.00,'Quintal',NULL,NULL,'Vijayawada Mandi, AP','','Daily Market Rate',0,0,'2026-12-15 05:39:29','2026-12-15 05:39:29'),(26,'2026-12-15','Cotton','cotton',7320.00,'Quintal',NULL,NULL,'Guntur Cotton Yard, AP','','Daily Market Rate',0,0,'2026-12-15 05:39:29','2026-12-15 05:39:29'),(27,'2026-12-15','Chilli','chilli',17250.00,'Quintal',NULL,NULL,'Guntur Chilli Yard, AP','','Daily Market Rate',0,0,'2026-12-15 05:39:29','2026-12-15 05:39:29'),(28,'2026-12-15','Groundnut','groundnut',6640.00,'Quintal',NULL,NULL,'Kurnool APMC, AP','','Daily Market Rate',0,0,'2026-12-15 05:39:29','2026-12-15 05:39:29'),(29,'2026-12-15','Maize','maize',2150.00,'Quintal',NULL,NULL,'Nizamabad Mandi, TS','','Daily Market Rate',0,0,'2026-12-15 05:39:29','2026-12-15 05:39:29'),(30,'2026-12-15','Tomato','tomato',2540.00,'Quintal',NULL,NULL,'Madanapalle Market, AP','','Daily Market Rate',0,0,'2026-12-15 05:39:29','2026-12-15 05:39:29'),(31,'2026-12-15','Sugarcane','sugarcane',345.00,'Quintal',NULL,NULL,'Mandya Yard, KA','','Daily Market Rate',0,0,'2026-12-15 05:39:29','2026-12-15 05:39:29');
/*!40000 ALTER TABLE `marketprices` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `notification_preferences`
--

DROP TABLE IF EXISTS `notification_preferences`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `notification_preferences` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `UserId` int NOT NULL DEFAULT '0',
  `General` tinyint(1) NOT NULL DEFAULT '1',
  `Payments` tinyint(1) NOT NULL DEFAULT '1',
  `Loans` tinyint(1) NOT NULL DEFAULT '1',
  `LowStock` tinyint(1) NOT NULL DEFAULT '1',
  `Security` tinyint(1) NOT NULL DEFAULT '1',
  `UpdatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`Id`),
  UNIQUE KEY `UX_notification_preferences_UserId` (`UserId`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `notification_preferences`
--

LOCK TABLES `notification_preferences` WRITE;
/*!40000 ALTER TABLE `notification_preferences` DISABLE KEYS */;
INSERT INTO `notification_preferences` VALUES (1,0,1,1,1,1,1,'2026-12-03 09:22:03');
/*!40000 ALTER TABLE `notification_preferences` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `notification_states`
--

DROP TABLE IF EXISTS `notification_states`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `notification_states` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `UserId` int NOT NULL DEFAULT '0',
  `NotificationKey` varchar(150) NOT NULL,
  `IsRead` tinyint(1) NOT NULL DEFAULT '0',
  `IsCleared` tinyint(1) NOT NULL DEFAULT '0',
  `ReadAt` datetime DEFAULT NULL,
  `ClearedAt` datetime DEFAULT NULL,
  `FirstSeenAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `UpdatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`Id`),
  UNIQUE KEY `UX_notification_states_User_Key` (`UserId`,`NotificationKey`)
) ENGINE=InnoDB AUTO_INCREMENT=36 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `notification_states`
--

LOCK TABLES `notification_states` WRITE;
/*!40000 ALTER TABLE `notification_states` DISABLE KEYS */;
INSERT INTO `notification_states` VALUES (1,0,'stock-ctx-4',0,0,NULL,NULL,'2026-12-03 09:21:43','2026-12-03 09:21:43'),(2,6,'sec-login-196',1,0,'2026-12-03 09:59:17',NULL,'2026-12-03 09:59:17','2026-12-03 09:59:17'),(3,6,'sec-login-195',1,0,'2026-12-03 09:59:19',NULL,'2026-12-03 09:59:19','2026-12-03 09:59:19'),(4,6,'stock-ctx-3',1,0,'2026-12-03 10:15:52',NULL,'2026-12-03 10:15:44','2026-12-11 04:17:34'),(5,6,'upcoming-4',0,1,NULL,'2026-12-04 11:30:16','2026-12-04 10:58:08','2026-12-15 06:42:26'),(6,6,'upcoming-3',1,1,'2026-12-15 06:36:49','2026-12-15 07:20:08','2026-12-04 10:58:08','2026-12-15 07:20:08'),(7,6,'stock-ctx-6',1,0,'2026-12-15 06:36:51',NULL,'2026-12-04 10:58:08','2026-12-15 06:36:51'),(8,6,'stock-ctx-7',1,1,'2026-12-15 06:37:15','2026-12-15 07:20:08','2026-12-04 10:58:08','2026-12-15 07:20:08'),(9,6,'stock-ctx-5',1,0,'2026-12-04 10:58:08',NULL,'2026-12-04 10:58:08','2026-12-11 04:17:34'),(10,6,'stock-ctx-9',0,0,NULL,NULL,'2026-12-04 10:58:08','2026-12-15 06:36:29'),(11,6,'stock-ctx-4',1,0,'2026-12-04 10:58:08',NULL,'2026-12-04 10:58:08','2026-12-11 04:17:34'),(12,6,'recv-SAL-2026-004',0,0,NULL,NULL,'2026-12-04 10:58:08','2026-12-15 06:36:29'),(13,6,'recv-SAL-2026-002',0,0,NULL,NULL,'2026-12-04 10:58:08','2026-12-15 06:36:31'),(14,6,'recv-SAL-2026-001',0,0,NULL,NULL,'2026-12-04 10:58:08','2026-12-15 06:35:27'),(15,6,'loan-1',0,0,NULL,NULL,'2026-12-04 10:58:08','2026-12-15 06:36:32'),(16,6,'stock-ctx-8',1,1,'2026-12-15 07:20:08','2026-12-15 07:20:08','2026-12-04 10:58:08','2026-12-15 07:20:08'),(17,6,'fin-pay-3',1,0,'2026-12-04 10:58:08',NULL,'2026-12-04 10:58:08','2026-12-11 04:17:34'),(18,6,'rec-3',1,0,'2026-12-08 06:16:39',NULL,'2026-12-04 10:58:08','2026-12-11 04:17:34'),(19,6,'tx-SAL-2026-004',1,0,'2026-12-08 06:16:39',NULL,'2026-12-04 10:58:08','2026-12-11 04:17:34'),(20,6,'act-ACT-2025-04',1,0,'2026-12-04 10:58:08',NULL,'2026-12-04 10:58:08','2026-12-11 04:17:34'),(21,6,'act-ACT-2025-05',1,0,'2026-12-04 10:58:08',NULL,'2026-12-04 10:58:08','2026-12-11 04:17:34'),(22,6,'tx-SAL-2026-003',1,0,'2026-12-04 10:58:08',NULL,'2026-12-04 10:58:08','2026-12-11 04:17:34'),(23,6,'rec-1',1,0,'2026-12-04 10:58:08',NULL,'2026-12-04 10:58:08','2026-12-11 04:17:34'),(24,6,'fin-pay-1',1,0,'2026-12-04 10:58:08',NULL,'2026-12-04 10:58:08','2026-12-11 04:17:34'),(25,6,'rec-2',1,0,'2026-12-04 10:58:08',NULL,'2026-12-04 10:58:08','2026-12-11 04:17:34'),(26,6,'fin-pay-2',1,0,'2026-12-04 10:58:08',NULL,'2026-12-04 10:58:08','2026-12-11 04:17:34'),(27,6,'spay-SPAY-2026-001',1,0,'2026-12-04 10:58:08',NULL,'2026-12-04 10:58:08','2026-12-11 04:17:34'),(28,6,'act-ACT-2025-03',1,0,'2026-12-04 10:58:08',NULL,'2026-12-04 10:58:08','2026-12-11 04:17:34'),(29,6,'tx-EXP-2026-0097',1,0,'2026-12-10 16:13:02',NULL,'2026-12-10 16:13:02','2026-12-11 04:17:34'),(30,6,'recv-SAL-2026-003',0,0,NULL,NULL,'2026-12-11 04:17:34','2026-12-15 06:36:31'),(31,6,'spay-SPAY-2026-002',1,0,'2026-12-11 04:17:34',NULL,'2026-12-11 04:17:34','2026-12-11 04:17:34'),(32,6,'act-ACT-2026-06',0,0,NULL,NULL,'2026-12-15 06:33:53','2026-12-15 06:36:33'),(33,6,'act-ACT-2026-07',0,0,NULL,NULL,'2026-12-15 06:34:59','2026-12-15 06:36:34'),(34,6,'upcoming-6',1,1,'2026-12-15 07:20:08','2026-12-15 07:20:08','2026-12-15 07:20:08','2026-12-15 07:20:08'),(35,6,'stock-ctx-12',1,1,'2026-12-15 07:20:08','2026-12-15 07:20:08','2026-12-15 07:20:08','2026-12-15 07:20:08');
/*!40000 ALTER TABLE `notification_states` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `payment_modes`
--

DROP TABLE IF EXISTS `payment_modes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `payment_modes` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `Code` varchar(50) NOT NULL,
  `Name` varchar(80) NOT NULL,
  `Description` varchar(250) DEFAULT NULL,
  `IsBankLinked` tinyint(1) NOT NULL DEFAULT '1',
  `IsActive` tinyint(1) NOT NULL DEFAULT '1',
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`Id`),
  UNIQUE KEY `UX_payment_modes_Code` (`Code`)
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `payment_modes`
--

LOCK TABLES `payment_modes` WRITE;
/*!40000 ALTER TABLE `payment_modes` DISABLE KEYS */;
INSERT INTO `payment_modes` VALUES (1,'CASH','Cash','Physical cash disbursement or collection',0,1,'2026-12-07 04:16:07'),(2,'BANK_TRANSFER','Bank Transfer','Direct bank transfer / IMPS / RTGS / NEFT',1,1,'2026-12-07 04:16:07'),(3,'UPI','UPI','Unified Payments Interface instant transfer',1,1,'2026-12-07 04:16:07'),(4,'NEFT','NEFT','National Electronic Funds Transfer',1,1,'2026-12-07 04:16:07'),(5,'RTGS','RTGS','Real Time Gross Settlement',1,1,'2026-12-07 04:16:07'),(6,'CHEQUE','Cheque','Bank cheque payment or receipt',1,1,'2026-12-07 04:16:07'),(7,'ECS','Auto Debit / ECS','Electronic Clearing Service / NACH mandate',1,1,'2026-12-07 04:16:07'),(8,'OTHER','Other','Other payment method',0,1,'2026-12-07 04:16:07');
/*!40000 ALTER TABLE `payment_modes` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `permissions`
--

DROP TABLE IF EXISTS `permissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `permissions` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `Name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Description` varchar(250) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Module` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'General',
  PRIMARY KEY (`Id`),
  UNIQUE KEY `Name` (`Name`)
) ENGINE=InnoDB AUTO_INCREMENT=28 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `permissions`
--

LOCK TABLES `permissions` WRITE;
/*!40000 ALTER TABLE `permissions` DISABLE KEYS */;
INSERT INTO `permissions` VALUES (1,'users.view','View system users and details','Users'),(2,'users.create','Create new system users','Users'),(3,'users.edit','Edit existing users','Users'),(4,'users.delete','Soft-delete users','Users'),(5,'users.status','Activate or deactivate user accounts','Users'),(6,'users.roles','Assign roles to users','Users'),(7,'roles.view','View roles and access rules','Roles'),(8,'roles.manage','Create and modify roles','Roles'),(9,'company.view','View organization details','Company'),(10,'company.manage','Manage company profile and settings','Company'),(11,'audit.view','View security audit logs and login history','Audit'),(12,'agriculture.view','View crops, plots, and farm cycles','Agriculture'),(13,'agriculture.manage','Manage agricultural plans and harvest','Agriculture'),(14,'finance.view','View transactions, ledgers, and accounts','Finance'),(15,'finance.manage','Manage farm invoices, payroll, and expenses','Finance'),(16,'inventory.view','View fertilizers, seeds, and equipment stock','Inventory'),(17,'inventory.manage','Stock intake, issuance, and adjustments','Inventory'),(18,'reports.view','Generate and export business intelligence reports','Reports'),(19,'Dashboard.View','View main farm financial dashboard','Dashboard'),(20,'AuditLogs.View','View audit logs and login history','Settings'),(21,'Farmers.Manage','Manage farmers, addresses, and bank accounts','Masters'),(22,'Farms.Manage','Manage farms, land details, and documents','Masters'),(23,'Crops.Manage','Manage crops, seasons, and crop activities','Agriculture'),(24,'Income.Manage','Manage farm income transactions and receipts','Finance'),(25,'Expenses.Manage','Manage farm expense transactions and payments','Finance'),(26,'Purchases.Manage','Manage suppliers and purchase orders','Inventory'),(27,'Sales.Manage','Manage produce sales and customer receivables','Sales');
/*!40000 ALTER TABLE `permissions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `product_categories`
--

DROP TABLE IF EXISTS `product_categories`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `product_categories` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `Name` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `CategoryName` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Description` varchar(250) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `IsActive` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`Id`),
  UNIQUE KEY `CategoryName` (`CategoryName`)
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `product_categories`
--

LOCK TABLES `product_categories` WRITE;
/*!40000 ALTER TABLE `product_categories` DISABLE KEYS */;
INSERT INTO `product_categories` VALUES (1,'Seeds','','Agricultural seeds and saplings',1),(2,'Fertilizers',NULL,'Chemical, organic, and complex plant nutrients',1),(3,'Pesticides',NULL,'Chemical insecticides, fungicides, and herbicides for pest control',1),(4,'Sprayer Chemicals',NULL,'Specialized liquid sprays, adjuvants, and micronutrients',1),(5,'Spare Parts',NULL,'Tractor, tiller, irrigation pump, and sprayer spare parts',1),(6,'Consumables',NULL,'Drip lateral pipes, ropes, tarpaulins, and farm consumables',1),(7,'Fertilizers',NULL,'Chemical, organic, and complex plant nutrients',1),(8,'Pesticides',NULL,'Chemical insecticides, fungicides, and herbicides for pest control',1),(9,'Sprayer Chemicals',NULL,'Specialized liquid sprays, adjuvants, and micronutrients',1),(10,'Spare Parts',NULL,'Tractor, tiller, irrigation pump, and sprayer spare parts',1),(11,'Consumables',NULL,'Drip lateral pipes, ropes, tarpaulins, and farm consumables',1);
/*!40000 ALTER TABLE `product_categories` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `products`
--

DROP TABLE IF EXISTS `products`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `products` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `Code` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Name` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `CategoryId` int NOT NULL,
  `UnitId` int NOT NULL DEFAULT '1',
  `ProductCode` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ProductName` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Unit` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Bags',
  `UnitPrice` decimal(10,2) NOT NULL DEFAULT '0.00',
  `ReorderLevel` decimal(18,2) NOT NULL DEFAULT '0.00',
  `Status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Active',
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `StandardCost` decimal(18,2) NOT NULL DEFAULT '0.00',
  `Description` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `IsActive` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`Id`),
  UNIQUE KEY `ProductCode` (`ProductCode`),
  KEY `fk_products_category` (`CategoryId`),
  CONSTRAINT `fk_products_category` FOREIGN KEY (`CategoryId`) REFERENCES `product_categories` (`Id`)
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `products`
--

LOCK TABLES `products` WRITE;
/*!40000 ALTER TABLE `products` DISABLE KEYS */;
INSERT INTO `products` VALUES (5,'PRD-021','Urea 46% Nitrogen Fertilizer',7,5,NULL,NULL,'Bags',0.00,40.00,'Active','2026-12-04 14:37:39',270.00,'High-nitrogen granular fertilizer for paddy and cotton crops',0),(6,'PRD-022','DAP 18-46-0 Complex Fertilizer',7,5,NULL,NULL,'Bags',0.00,35.00,'Active','2026-12-04 14:37:39',1350.00,'Di-ammonium phosphate basal fertilizer',0),(7,'PRD-023','Paddy Seeds (BPT 5204 Samba Mahsuri)',1,1,NULL,NULL,'Bags',0.00,100.00,'Active','2026-12-04 14:37:39',68.00,'High-yield fine grain paddy seed variety',1),(8,'PRD-024','Glyphosate 41% SL Herbicide',8,3,NULL,NULL,'Bags',0.00,25.00,'Active','2026-12-04 14:37:40',480.00,'Broad-spectrum systemic herbicide',1),(9,'PRD-025','Neem Oil Biopesticide 1500 PPM',9,7,NULL,NULL,'Bags',0.00,20.00,'Active','2026-12-04 14:37:40',320.00,'Organic botanical pest control spray',1),(10,'PRD-026','Knapsack Sprayer Brass Nozzle Set',10,8,NULL,NULL,'Bags',0.00,15.00,'Active','2026-12-04 14:37:40',185.00,'Replacement brass spray nozzles for field sprayers',1),(12,'PRD-027','coconet seeds',1,5,NULL,NULL,'Bags',0.00,10.00,'Active','2026-12-15 12:00:46',1000.00,NULL,1);
/*!40000 ALTER TABLE `products` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `purchase_items`
--

DROP TABLE IF EXISTS `purchase_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `purchase_items` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `PurchaseId` int NOT NULL,
  `ProductName` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Unit` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Quantity` decimal(18,2) NOT NULL DEFAULT '0.00',
  `Rate` decimal(18,2) NOT NULL DEFAULT '0.00',
  `Discount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `TaxRate` decimal(18,2) NOT NULL DEFAULT '0.00',
  `Total` decimal(18,2) NOT NULL DEFAULT '0.00',
  PRIMARY KEY (`Id`),
  KEY `fk_purch_item_purch` (`PurchaseId`),
  CONSTRAINT `fk_purch_item_purch` FOREIGN KEY (`PurchaseId`) REFERENCES `purchases` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `purchase_items`
--

LOCK TABLES `purchase_items` WRITE;
/*!40000 ALTER TABLE `purchase_items` DISABLE KEYS */;
INSERT INTO `purchase_items` VALUES (3,2,'Urea 46% Nitrogen Fertilizer','bag',40.00,270.00,200.00,540.00,11140.00),(4,3,'Paddy Seeds (BPT 5204 Samba Mahsuri)','kg',80.00,68.00,0.00,0.00,5440.00),(6,4,'Glyphosate 41% SL Herbicide','L',10.00,480.00,100.00,240.00,4940.00),(7,5,'Knapsack Sprayer Brass Nozzle Set','nos',27.00,100.00,10.00,0.00,2690.00),(8,6,'coconet seeds','bag',1.00,200.00,5.00,5.00,200.00);
/*!40000 ALTER TABLE `purchase_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `purchase_payments`
--

DROP TABLE IF EXISTS `purchase_payments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `purchase_payments` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `PurchaseId` int NOT NULL,
  `Amount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `PaymentMode` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Cash',
  `BankOrCash` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ReferenceNumber` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `PaymentDate` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `Notes` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`Id`),
  KEY `fk_purch_pay_purch` (`PurchaseId`),
  CONSTRAINT `fk_purch_pay_purch` FOREIGN KEY (`PurchaseId`) REFERENCES `purchases` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `purchase_payments`
--

LOCK TABLES `purchase_payments` WRITE;
/*!40000 ALTER TABLE `purchase_payments` DISABLE KEYS */;
INSERT INTO `purchase_payments` VALUES (1,2,11140.00,'Cash','Cash',NULL,'2026-12-04 09:07:55',NULL),(2,3,3000.00,'Cash','Cash',NULL,'2026-12-04 09:08:01',NULL),(3,5,2690.00,'Cash','Cash',NULL,'2026-12-15 06:23:34',NULL);
/*!40000 ALTER TABLE `purchase_payments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `purchases`
--

DROP TABLE IF EXISTS `purchases`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `purchases` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `FarmerId` int DEFAULT NULL,
  `SupplierId` bigint unsigned DEFAULT NULL,
  `PurchaseNo` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `PurchaseDate` date NOT NULL,
  `SubTotal` decimal(18,2) NOT NULL DEFAULT '0.00',
  `DiscountAmount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `TaxAmount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `TotalAmount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `PaidAmount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `BalanceAmount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `PaymentStatus` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Pending',
  `Notes` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `FarmId` bigint DEFAULT NULL,
  `CropId` bigint DEFAULT NULL,
  `OwnerUserId` int DEFAULT NULL,
  `TenantId` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`Id`),
  UNIQUE KEY `PurchaseNo` (`PurchaseNo`),
  KEY `fk_purch_farmer` (`FarmerId`),
  KEY `fk_purch_supplier` (`SupplierId`),
  CONSTRAINT `fk_purch_farmer` FOREIGN KEY (`FarmerId`) REFERENCES `farmers` (`Id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_purch_supplier` FOREIGN KEY (`SupplierId`) REFERENCES `suppliers` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `purchases`
--

LOCK TABLES `purchases` WRITE;
/*!40000 ALTER TABLE `purchases` DISABLE KEYS */;
INSERT INTO `purchases` VALUES (2,1,2,'PUR-20261204-0001','2026-11-29',10800.00,200.00,540.00,11140.00,11140.00,0.00,'Paid','Kharif urea consignment','2026-12-04 14:37:56',3,1,NULL,NULL),(3,3,1,'PUR-20261204-0002','2026-12-01',5440.00,0.00,0.00,5440.00,3000.00,2440.00,'Partial','Samba Mahsuri seeds','2026-12-04 14:38:00',4,2,NULL,NULL),(4,1,3,'PUR-20261204-0003','2026-12-03',4800.00,100.00,240.00,4940.00,0.00,4940.00,'Overdue','Herbicide batch replenishment','2026-12-04 14:38:01',3,3,NULL,NULL),(5,6,1,'PUR-20261215-0004','2026-12-15',2700.00,10.00,0.00,2690.00,2690.00,0.00,'Paid',NULL,'2026-12-15 11:53:34',5,1,NULL,NULL),(6,6,1,'PUR-20261215-0005','2026-12-15',200.00,5.00,5.00,200.00,0.00,200.00,'Pending',NULL,'2026-12-15 12:23:53',5,1,NULL,NULL);
/*!40000 ALTER TABLE `purchases` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `rental_land_documents`
--

DROP TABLE IF EXISTS `rental_land_documents`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `rental_land_documents` (
  `Id` char(36) NOT NULL,
  `RentalLandId` int NOT NULL,
  `FileName` varchar(255) NOT NULL DEFAULT '',
  `FileSize` bigint NOT NULL DEFAULT '0',
  `UploadedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `StorageFileName` varchar(255) NOT NULL DEFAULT '',
  PRIMARY KEY (`Id`),
  KEY `IX_rental_land_documents_RentalLandId` (`RentalLandId`),
  CONSTRAINT `FK_rental_land_documents_rental_lands` FOREIGN KEY (`RentalLandId`) REFERENCES `rental_lands` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `rental_land_documents`
--

LOCK TABLES `rental_land_documents` WRITE;
/*!40000 ALTER TABLE `rental_land_documents` DISABLE KEYS */;
/*!40000 ALTER TABLE `rental_land_documents` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `rental_lands`
--

DROP TABLE IF EXISTS `rental_lands`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `rental_lands` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `FarmerId` int DEFAULT NULL,
  `TenantName` varchar(150) NOT NULL DEFAULT '',
  `TenantCountryCode` varchar(20) NOT NULL DEFAULT '+91',
  `TenantMobile` varchar(30) NOT NULL DEFAULT '',
  `SurveyNumber` varchar(100) NOT NULL DEFAULT '',
  `LandArea` decimal(18,2) NOT NULL DEFAULT '0.00',
  `AreaUnit` varchar(30) NOT NULL DEFAULT 'Acres',
  `Village` varchar(120) NOT NULL DEFAULT '',
  `Mandal` varchar(120) NOT NULL DEFAULT '',
  `District` varchar(120) NOT NULL DEFAULT '',
  `State` varchar(120) NOT NULL DEFAULT '',
  `PinCode` varchar(20) NOT NULL DEFAULT '',
  `RentAmount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `RentFrequency` varchar(50) NOT NULL DEFAULT 'Monthly',
  `LeaseStartDate` varchar(30) NOT NULL DEFAULT '2026-06-01',
  `LeaseEndDate` varchar(30) NOT NULL DEFAULT '2027-05-31',
  `LeasePeriod` varchar(100) NOT NULL DEFAULT '1 Year (2026-2027)',
  `Status` varchar(30) NOT NULL DEFAULT 'Active',
  `Remarks` varchar(500) DEFAULT NULL,
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`Id`),
  KEY `IX_rental_lands_FarmerId` (`FarmerId`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `rental_lands`
--

LOCK TABLES `rental_lands` WRITE;
/*!40000 ALTER TABLE `rental_lands` DISABLE KEYS */;
INSERT INTO `rental_lands` VALUES (3,21,'rahul','+91','+91 7981114127','123/32',17.00,'Acres','Bangalore Sub Foreign Post','Bangalore North','Bangalore','Karnataka','560025',345678.00,'Monthly','2027-06-01','2027-12-15','1 Year (2026-2027)','Active',NULL,'2026-12-01 10:11:13'),(4,21,'Meghana','+91','+91 8487474866','140/YB',20.00,'Acres','Old Malakpet','Saidabad','Hyderabad','Telangana','500036',50000.00,'Monthly','2026-12-01','2027-12-01','1 Year (2026-2027)','Active',NULL,'2026-12-01 10:12:09'),(5,21,'ijaz','+91','+91 7981114127','123/33',15.00,'Acres','Museum Road','Bangalore North','Bangalore','Karnataka','560025',150000.00,'Monthly','2026-11-03','2026-12-31','1 Year (2026-2027)','Active',NULL,'2026-12-08 06:35:50');
/*!40000 ALTER TABLE `rental_lands` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `role_permissions`
--

DROP TABLE IF EXISTS `role_permissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `role_permissions` (
  `RoleId` int NOT NULL,
  `PermissionId` int NOT NULL,
  PRIMARY KEY (`RoleId`,`PermissionId`),
  KEY `fk_role_permissions_permission` (`PermissionId`),
  CONSTRAINT `fk_role_permissions_permission` FOREIGN KEY (`PermissionId`) REFERENCES `permissions` (`Id`) ON DELETE CASCADE,
  CONSTRAINT `fk_role_permissions_role` FOREIGN KEY (`RoleId`) REFERENCES `roles` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `role_permissions`
--

LOCK TABLES `role_permissions` WRITE;
/*!40000 ALTER TABLE `role_permissions` DISABLE KEYS */;
INSERT INTO `role_permissions` VALUES (1,1),(1,2),(1,3),(1,4),(1,5),(1,6),(1,7),(1,8),(1,9),(1,10),(1,11),(1,12),(2,12),(4,12),(5,12),(6,12),(7,12),(8,12),(1,13),(1,14),(2,14),(3,14),(1,15),(1,16),(8,16),(1,17),(2,17),(4,17),(5,17),(6,17),(1,18),(2,18),(3,18),(4,18),(9,18),(1,19),(2,19),(3,19),(4,19),(5,19),(6,19),(7,19),(8,19),(9,19),(1,20),(1,21),(2,21),(1,22),(2,22),(4,22),(5,22),(1,23),(2,23),(4,23),(5,23),(7,23),(1,24),(2,24),(3,24),(1,25),(2,25),(3,25),(1,26),(2,26),(3,26),(1,27),(2,27),(3,27);
/*!40000 ALTER TABLE `role_permissions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `roles`
--

DROP TABLE IF EXISTS `roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `roles` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `Name` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Description` varchar(250) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `IsActive` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`Id`),
  UNIQUE KEY `Name` (`Name`)
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `roles`
--

LOCK TABLES `roles` WRITE;
/*!40000 ALTER TABLE `roles` DISABLE KEYS */;
INSERT INTO `roles` VALUES (1,'Administrator','Full administrative access across all farm modules and settings.','2026-11-17 12:43:22',1),(2,'Manager','Oversees daily farm operations, workforce, inventory, and reports.','2026-11-17 12:43:22',1),(3,'Accountant','Manages farm accounting, expenses, sales, invoices, and financial reports.','2026-11-17 12:43:22',1),(4,'Agronomist','Advises on crop health, soil preparation, planting cycles, and fertilizers.','2026-11-17 12:43:22',1),(5,'Field Supervisor','Monitors field laborers, machinery usage, and daily harvest logs.','2026-11-17 12:43:22',1),(6,'Technician','Calibrates smart sensors, drip irrigation systems, and drone telemetry.','2026-11-17 12:43:22',1),(7,'Farmer','Field owner and basic operator profile.','2026-11-17 12:43:22',1),(8,'Field Staff','Record field activities, attendance, and basic farm updates','2026-11-19 13:01:18',1),(9,'Viewer','Read-only access to dashboards and reports','2026-11-19 13:01:18',1);
/*!40000 ALTER TABLE `roles` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sales`
--

DROP TABLE IF EXISTS `sales`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sales` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `SalesNo` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `SalesDate` date NOT NULL,
  `BuyerId` int DEFAULT NULL,
  `Buyer` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Farm` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Crop` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Quantity` decimal(18,2) NOT NULL,
  `Unit` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'kg',
  `Rate` decimal(18,2) NOT NULL,
  `GrossAmount` decimal(18,2) NOT NULL,
  `Commission` decimal(18,2) NOT NULL DEFAULT '0.00',
  `Transport` decimal(18,2) NOT NULL DEFAULT '0.00',
  `NetAmount` decimal(18,2) NOT NULL,
  `PaymentStatus` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Pending',
  `Remarks` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `UpdatedAt` datetime DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  `OwnerUserId` int DEFAULT NULL,
  `TenantId` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci DEFAULT NULL,
  PRIMARY KEY (`Id`),
  UNIQUE KEY `SalesNo` (`SalesNo`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sales`
--

LOCK TABLES `sales` WRITE;
/*!40000 ALTER TABLE `sales` DISABLE KEYS */;
INSERT INTO `sales` VALUES (1,'SAL-2026-001','2026-10-25',NULL,'Sri Lakshmi Traders','Farm 1','Paddy (Rice)',100.00,'Quintals',2250.00,225000.00,2000.00,3000.00,220000.00,'Completed',NULL,'2026-11-17 14:47:55',NULL,NULL,NULL),(2,'SAL-2026-002','2026-11-25',5,'P. Satyanarayana','bhargav','Paddy (Rice)',1234.00,'Ton',234.00,288756.00,123.00,1500.00,287133.00,'Pending',NULL,'2026-11-25 06:58:13','2026-12-15 06:27:32',NULL,NULL),(3,'SAL-2026-003','2026-11-25',5,'Annapurna Rice Millers','Farm 2 (Canal Block)','Tomato',123.00,'Bags',1234567.00,151851741.00,3412344.00,100000.00,148339397.00,'Pending',NULL,'2026-11-25 07:02:08','2026-12-15 09:03:49',NULL,NULL),(4,'SAL-2026-004','2026-12-01',NULL,'N. Sambasiva Rao','Rain','Cotton',27.01,'Quintals',12.01,324.39,7.00,9.00,308.39,'Paid',NULL,'2026-12-03 10:26:57','2026-12-15 07:00:36',NULL,NULL),(6,'SAL-2026-005','2026-12-15',7,'sriram','mango','Cotton',12.00,'Ton',15000.00,180000.00,2000.00,4000.00,174000.00,'Partially Paid',NULL,'2026-12-15 06:56:47','2026-12-15 09:22:38',NULL,NULL);
/*!40000 ALTER TABLE `sales` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `salesitems`
--

DROP TABLE IF EXISTS `salesitems`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `salesitems` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `SaleId` int DEFAULT NULL,
  `SalesNo` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Crop` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Quantity` decimal(18,2) NOT NULL,
  `Unit` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'kg',
  `Rate` decimal(18,2) NOT NULL,
  `Amount` decimal(18,2) NOT NULL,
  `CreatedAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`Id`),
  KEY `IX_SalesItems_SaleId` (`SaleId`),
  KEY `IX_SalesItems_SalesNo` (`SalesNo`),
  CONSTRAINT `FK_SalesItems_Sales_SaleId` FOREIGN KEY (`SaleId`) REFERENCES `sales` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `salesitems`
--

LOCK TABLES `salesitems` WRITE;
/*!40000 ALTER TABLE `salesitems` DISABLE KEYS */;
INSERT INTO `salesitems` VALUES (1,1,'SAL-2026-001','Paddy (Rice)',100.00,'Quintals',2250.00,225000.00,'2026-11-17 14:47:55.000000'),(2,2,'SAL-2026-002','Paddy (Rice)',1234.00,'Ton',234.00,288756.00,'2026-11-25 06:58:13.484151'),(3,3,'SAL-2026-003','Tomato',123.00,'Bags',1234567.00,151851741.00,'2026-11-25 07:02:07.940625'),(4,4,'SAL-2026-004','Cotton',27.01,'Quintals',12.01,324.39,'2026-12-03 10:26:57.335881'),(6,6,'SAL-2026-005','Cotton',12.00,'Ton',15000.00,180000.00,'2026-12-15 06:56:46.505260');
/*!40000 ALTER TABLE `salesitems` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `salespayments`
--

DROP TABLE IF EXISTS `salespayments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `salespayments` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `SaleId` int DEFAULT NULL,
  `BuyerId` int DEFAULT NULL,
  `PaymentNo` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `PaymentDate` datetime(6) NOT NULL,
  `Buyer` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `SalesNo` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `PaymentAmount` decimal(18,2) NOT NULL,
  `PaymentMode` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Bank',
  `ReferenceNo` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Remarks` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `CreatedAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `UpdatedAt` datetime(6) DEFAULT NULL,
  `OwnerUserId` int DEFAULT NULL,
  `TenantId` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`Id`),
  UNIQUE KEY `PaymentNo` (`PaymentNo`),
  KEY `IX_SalesPayments_Buyer` (`Buyer`),
  KEY `IX_SalesPayments_BuyerId` (`BuyerId`),
  KEY `IX_SalesPayments_SaleId` (`SaleId`),
  KEY `IX_SalesPayments_SalesNo` (`SalesNo`),
  CONSTRAINT `FK_SalesPayments_Buyers_BuyerId` FOREIGN KEY (`BuyerId`) REFERENCES `buyers` (`Id`) ON DELETE SET NULL,
  CONSTRAINT `FK_SalesPayments_Sales_SaleId` FOREIGN KEY (`SaleId`) REFERENCES `sales` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `salespayments`
--

LOCK TABLES `salespayments` WRITE;
/*!40000 ALTER TABLE `salespayments` DISABLE KEYS */;
INSERT INTO `salespayments` VALUES (1,1,1,'SPAY-2026-001','2026-10-25 00:00:00.000000','Sri Lakshmi Traders','SAL-2026-001',220000.00,'Bank','UTR-HDFC-99238472','Full settlement for Paddy harvest sales','2026-11-20 09:16:05.185712',NULL,NULL,NULL),(4,4,NULL,'SPAY-2026-004','2026-12-01 00:00:00.000000','N. Sambasiva Rao','SAL-2026-004',308.40,'Bank',NULL,'Receivable settlement for SAL-2026-004','2026-12-15 07:00:36.287083',NULL,NULL,NULL),(5,6,7,'SPAY-2026-005','2026-12-15 00:00:00.000000','sriram','SAL-2026-005',4.00,'Bank',NULL,'Receivable settlement for SAL-2026-005','2026-12-15 07:03:54.650353',NULL,NULL,NULL);
/*!40000 ALTER TABLE `salespayments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `soil_types`
--

DROP TABLE IF EXISTS `soil_types`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `soil_types` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `Name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Description` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `IsActive` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`Id`),
  UNIQUE KEY `Name` (`Name`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `soil_types`
--

LOCK TABLES `soil_types` WRITE;
/*!40000 ALTER TABLE `soil_types` DISABLE KEYS */;
INSERT INTO `soil_types` VALUES (1,'Black Soil','High clay content cotton soil',1),(2,'Red Soil','Iron-rich porous agricultural soil',1),(3,'Alluvial Soil','River basin highly fertile silt soil',1),(4,'Clay Loam','Balanced moisture-retaining loam',1),(5,'Sandy Loam','Fast-draining sandy loam soil',1),(6,'Laterite Soil','Acidic high rainfall region soil',1);
/*!40000 ALTER TABLE `soil_types` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `stock_adjustments`
--

DROP TABLE IF EXISTS `stock_adjustments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `stock_adjustments` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `AdjustmentNumber` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `AdjustmentDate` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `ProductId` int NOT NULL,
  `StorageLocation` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Main Warehouse',
  `BookStock` decimal(18,2) NOT NULL DEFAULT '0.00',
  `PhysicalStock` decimal(18,2) NOT NULL DEFAULT '0.00',
  `Reason` varchar(250) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Remarks` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `AdjustmentType` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ApprovedBy` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`Id`),
  UNIQUE KEY `AdjustmentNumber` (`AdjustmentNumber`),
  KEY `fk_stock_adj_prod` (`ProductId`),
  CONSTRAINT `fk_stock_adj_prod` FOREIGN KEY (`ProductId`) REFERENCES `products` (`Id`) ON DELETE RESTRICT
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stock_adjustments`
--

LOCK TABLES `stock_adjustments` WRITE;
/*!40000 ALTER TABLE `stock_adjustments` DISABLE KEYS */;
INSERT INTO `stock_adjustments` VALUES (2,'ADJ-2026-0001','2026-12-04 09:08:07',6,'Main Warehouse',18.00,16.00,'Damaged Stock / Moisture','2 moisture-caked bags written off','Decrease','Prathap (Farm Manager)'),(3,'ADJ-2026-0002','2026-12-04 09:08:07',10,'North Field Storage Godown',30.00,47.00,'Physical Count Discrepancy','Found 2 extra units on top shelf','Increase','Warehouse Supervisor');
/*!40000 ALTER TABLE `stock_adjustments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `supplier_payments`
--

DROP TABLE IF EXISTS `supplier_payments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `supplier_payments` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `payment_code` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `payment_date` date NOT NULL,
  `supplier_id` bigint unsigned NOT NULL,
  `supplier_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `amount_paid` decimal(12,2) NOT NULL,
  `payment_mode` enum('Bank Transfer','UPI','Cheque','Cash','NEFT/RTGS') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Bank Transfer',
  `reference_no` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bank_account` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `owner_user_id` int DEFAULT NULL,
  `tenant_id` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `payment_code` (`payment_code`),
  KEY `fk_supplier_pay_supplier` (`supplier_id`),
  CONSTRAINT `fk_supplier_pay_supplier` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `supplier_payments`
--

LOCK TABLES `supplier_payments` WRITE;
/*!40000 ALTER TABLE `supplier_payments` DISABLE KEYS */;
INSERT INTO `supplier_payments` VALUES (1,'SPY-001','2026-10-16',1,'National Seeds Corporation',21250.00,'Bank Transfer','UTR-SBI-99238472','SBI Farm Operational A/C - 8812','Full settlement for invoice INV-NSC-4421','2026-11-19 07:31:20',NULL,NULL),(2,'SPY-002','2026-10-20',2,'IFFCO Agro Supplies',13500.00,'UPI','UPI-984912-332','SBI Farm Operational A/C - 8812','Settlement for invoice INV-IFFCO-891 via UPI','2026-11-19 07:31:20',NULL,NULL),(3,'SPY-003','2026-10-24',3,'Coromandel Agro Chemicals',25000.00,'Bank Transfer','UTR-HDFC-88123049','HDFC Agri Business A/C - 4102','Part payment for DAP shipment INV-CORO-312','2026-11-19 07:31:20',NULL,NULL);
/*!40000 ALTER TABLE `supplier_payments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `supplier_transactions`
--

DROP TABLE IF EXISTS `supplier_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `supplier_transactions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `transaction_code` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `transaction_date` date NOT NULL,
  `supplier_id` bigint unsigned NOT NULL,
  `supplier_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `transaction_type` enum('Purchase','Bill','Opening Balance','Debit Note','Credit Note') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Purchase',
  `reference_no` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `category` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `items_summary` text COLLATE utf8mb4_unicode_ci,
  `amount` decimal(12,2) NOT NULL DEFAULT '0.00',
  `paid_amount` decimal(12,2) NOT NULL DEFAULT '0.00',
  `balance_amount` decimal(12,2) NOT NULL DEFAULT '0.00',
  `payment_status` enum('Paid','Partially Paid','Pending','Overdue') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Pending',
  `notes` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `transaction_code` (`transaction_code`),
  KEY `fk_supplier_trans_supplier` (`supplier_id`),
  CONSTRAINT `fk_supplier_trans_supplier` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `supplier_transactions`
--

LOCK TABLES `supplier_transactions` WRITE;
/*!40000 ALTER TABLE `supplier_transactions` DISABLE KEYS */;
INSERT INTO `supplier_transactions` VALUES (1,'STX-001','2026-10-15',1,'National Seeds Corporation','Purchase','INV-NSC-4421','Seeds','Paddy Seeds (BPT 5204 Samba Masuri) - 25 Bags @ ₹850',21250.00,21250.00,0.00,'Paid','Kharif season seed stock delivery verified','2026-11-19 07:31:20'),(2,'STX-002','2026-10-18',2,'IFFCO Agro Supplies','Purchase','INV-IFFCO-891','Fertilizers','Urea Granular Fertilizer (45kg) - 50 Bags @ ₹270',13500.00,13500.00,0.00,'Paid','Delivered directly to Farm 1 storage godown','2026-11-19 07:31:20'),(3,'STX-003','2026-10-22',3,'Coromandel Agro Chemicals','Purchase','INV-CORO-312','Fertilizers','DAP Complex (50kg) - 30 Bags @ ₹1,350',40500.00,25000.00,15500.00,'Partially Paid','Partial payment released, balance due upon final field application','2026-11-19 07:31:20');
/*!40000 ALTER TABLE `supplier_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `suppliers`
--

DROP TABLE IF EXISTS `suppliers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `suppliers` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `FarmerId` int NOT NULL DEFAULT '1',
  `Name` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ContactPerson` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Phone` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `supplier_code` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `supplier_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `supplier_type` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'General',
  `mobile` varchar(15) COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `address` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `GstNumber` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `city` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `district` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `state` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `pin_code` varchar(10) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `gstin` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bank_name` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `account_number` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ifsc_code` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `branch_name` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `opening_balance` decimal(12,2) NOT NULL DEFAULT '0.00',
  `status` enum('Active','Inactive') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Active',
  `notes` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `owner_user_id` int DEFAULT NULL,
  `tenant_id` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `supplier_code` (`supplier_code`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `suppliers`
--

LOCK TABLES `suppliers` WRITE;
/*!40000 ALTER TABLE `suppliers` DISABLE KEYS */;
INSERT INTO `suppliers` VALUES (1,1,'National Seeds Corporation',NULL,'9849123410','SUP-001','National Seeds Corporation','Seeds','9849123410','contact@nationalseeds.gov.in','Plot 45, Industrial Estate, Autonagar','37AABCN1234F1Z8','Vijayawada','Krishna','Andhra Pradesh','520007','37AABCN1234F1Z8','State Bank of India','39876543210','SBIN0001234','Autonagar Branch',15000.00,'Active','Government certified foundation seeds distributor','2026-11-17 07:13:22',NULL,NULL),(2,1,'IFFCO Agro Supplies',NULL,'9849123411','SUP-002','IFFCO Agro Supplies','Fertilizers','9849123411','supplies@iffco.in','NH-16 Bypass Road, Tadepalli','37AAACI2014K1Z3','Tadepalli','Guntur','Andhra Pradesh','522501','37AAACI2014K1Z3','HDFC Bank','50200088192341','HDFC0000412','Tadepalli',24500.00,'Active','Primary cooperative supplier for chemical fertilizers and urea','2026-11-17 07:13:22',NULL,NULL),(3,1,'Coromandel Agro Chemicals',NULL,'9849123412','SUP-003','Coromandel Agro Chemicals','Fertilizers','9849123412','orders@coromandel.biz','Fertilizer City, Coromandel Gate','37AAACC4451D1ZP','Visakhapatnam','Visakhapatnam','Andhra Pradesh','530014','37AAACC4451D1ZP','ICICI Bank','004205011982','ICIC0000042','Vizag Port',0.00,'Active','Phosphatic fertilizers and water soluble nutrients','2026-11-17 07:13:22',NULL,NULL),(4,1,'Bayer CropScience',NULL,'9849123413','SUP-004','Bayer CropScience','Pesticides','9849123413','care@bayercropscience.com','Bayer House, Central Park, BKC','27AAACB2188E1ZT','Mumbai','Mumbai Suburban','Maharashtra','400051','27AAACB2188E1ZT','Citibank India','0341882901','CITI0000002','BKC Mumbai',32000.00,'Active','Crop protection products, fungicides, insecticides','2026-11-17 07:13:22',NULL,NULL);
/*!40000 ALTER TABLE `suppliers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `units`
--

DROP TABLE IF EXISTS `units`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `units` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `Name` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `ShortCode` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `IsActive` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`Id`)
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `units`
--

LOCK TABLES `units` WRITE;
/*!40000 ALTER TABLE `units` DISABLE KEYS */;
INSERT INTO `units` VALUES (1,'Kilograms','kg',1),(2,'Grams','g',1),(3,'Litres','L',1),(4,'Millilitres','ml',1),(5,'Bags','bag',1),(6,'Packets','pkt',1),(7,'Bottles','btl',1),(8,'Pieces / Numbers','nos',1),(9,'Litre','Litre',1),(10,'Quintals','Quintals',1);
/*!40000 ALTER TABLE `units` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `user_permissions`
--

DROP TABLE IF EXISTS `user_permissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_permissions` (
  `UserId` int NOT NULL,
  `PermissionId` int NOT NULL,
  PRIMARY KEY (`UserId`,`PermissionId`),
  KEY `fk_user_permissions_permission` (`PermissionId`),
  CONSTRAINT `fk_user_permissions_permission` FOREIGN KEY (`PermissionId`) REFERENCES `permissions` (`Id`) ON DELETE CASCADE,
  CONSTRAINT `fk_user_permissions_user` FOREIGN KEY (`UserId`) REFERENCES `users` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `user_permissions`
--

LOCK TABLES `user_permissions` WRITE;
/*!40000 ALTER TABLE `user_permissions` DISABLE KEYS */;
/*!40000 ALTER TABLE `user_permissions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `user_roles`
--

DROP TABLE IF EXISTS `user_roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_roles` (
  `UserId` int NOT NULL,
  `RoleId` int NOT NULL,
  PRIMARY KEY (`UserId`,`RoleId`),
  KEY `fk_user_roles_role` (`RoleId`),
  CONSTRAINT `fk_user_roles_role` FOREIGN KEY (`RoleId`) REFERENCES `roles` (`Id`) ON DELETE CASCADE,
  CONSTRAINT `fk_user_roles_user` FOREIGN KEY (`UserId`) REFERENCES `users` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `user_roles`
--

LOCK TABLES `user_roles` WRITE;
/*!40000 ALTER TABLE `user_roles` DISABLE KEYS */;
INSERT INTO `user_roles` VALUES (1,1),(6,1),(9,1),(2,2),(3,3),(4,4),(8,9);
/*!40000 ALTER TABLE `user_roles` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `UserCode` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Email` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `MobileNumber` varchar(25) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `PasswordHash` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `IsActive` tinyint(1) NOT NULL DEFAULT '1',
  `IsDeleted` tinyint(1) NOT NULL DEFAULT '0',
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `UpdatedAt` datetime DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  `LastLoginAt` datetime DEFAULT NULL,
  `ProfilePhoto` longtext COLLATE utf8mb4_unicode_ci,
  `PasswordResetToken` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ResetTokenExpires` datetime DEFAULT NULL,
  `TenantId` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `FarmerId` int DEFAULT NULL,
  PRIMARY KEY (`Id`),
  UNIQUE KEY `UserCode` (`UserCode`),
  UNIQUE KEY `Email` (`Email`),
  KEY `idx_users_email` (`Email`),
  KEY `idx_users_usercode` (`UserCode`),
  KEY `idx_users_isactive` (`IsActive`)
) ENGINE=InnoDB AUTO_INCREMENT=10 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` VALUES (2,'USR-002','Priya Sharma','priya.sharma@agriman.in','+91 98765 12340','$2a$11$Z5N8aUvYwUqyQ3k2E8aR/O4xR6lXy5gW0pQv9l6oG1g0Z4k2E8aR/',1,0,'2026-11-17 12:43:22',NULL,NULL,NULL,NULL,NULL,NULL,NULL),(3,'USR-003','Rahul Verma','rahul.verma@agriman.in','+91 91234 56780','$2a$11$Z5N8aUvYwUqyQ3k2E8aR/O4xR6lXy5gW0pQv9l6oG1g0Z4k2E8aR/',1,0,'2026-11-17 12:43:22',NULL,NULL,NULL,NULL,NULL,NULL,NULL),(4,'USR-004','Vikram Patel','vikram.patel@agriman.in','+91 98220 11223','$2a$11$Z5N8aUvYwUqyQ3k2E8aR/O4xR6lXy5gW0pQv9l6oG1g0Z4k2E8aR/',1,0,'2026-11-17 12:43:22',NULL,NULL,NULL,NULL,NULL,NULL,NULL),(8,'USR-005','Sec Test Viewer','secviewer_112721@agriman.in',NULL,'$2a$11$tTziii3dEpOvUDi0pMDRO.Eff9/nbtJbNFyBL4LPwf4QdAKzDkln2',0,1,'2026-12-04 11:27:23','2026-12-04 11:27:24','2026-12-04 11:27:24',NULL,NULL,NULL,NULL,NULL),(9,'USR-001','Prathap G','gprathap922@gmail.com','+91 98491 23456','$2a$11$q9p5Gz7k/bCjZz8Yp1wA2uL2xK5gW0pQv9l6oG1g0Z4k2E8aR/O4x',1,0,'2026-12-15 15:29:06',NULL,NULL,NULL,NULL,NULL,NULL,NULL);
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping routines for database 'agriman_db'
--
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-12-15 15:41:22

USE `agriman_db`;

-- MySQL dump 10.13  Distrib 8.0.46, for Win64 (x86_64)
--
-- Host: localhost    Database: agriman_db
-- ------------------------------------------------------
-- Server version	8.0.46

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `refresh_tokens`
--

DROP TABLE IF EXISTS `refresh_tokens`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `refresh_tokens` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `UserId` int NOT NULL,
  `Token` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `ExpiresAt` datetime NOT NULL,
  `IsRevoked` tinyint(1) NOT NULL DEFAULT '0',
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`Id`),
  KEY `fk_refresh_tokens_user` (`UserId`),
  CONSTRAINT `fk_refresh_tokens_user` FOREIGN KEY (`UserId`) REFERENCES `users` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=140 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `password_resets`
--

DROP TABLE IF EXISTS `password_resets`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `password_resets` (
  `Id` int NOT NULL AUTO_INCREMENT,
  `Identifier` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `UserId` int DEFAULT NULL,
  `Otp` varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL,
  `ResetToken` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `IsVerified` tinyint(1) NOT NULL DEFAULT '0',
  `IsUsed` tinyint(1) NOT NULL DEFAULT '0',
  `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `ExpiresAt` datetime NOT NULL,
  `UsedAt` datetime DEFAULT NULL,
  `IpAddress` varchar(60) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`Id`),
  KEY `idx_pw_identifier` (`Identifier`),
  KEY `fk_pw_resets_user` (`UserId`),
  CONSTRAINT `fk_pw_resets_user` FOREIGN KEY (`UserId`) REFERENCES `users` (`Id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-12-15 15:41:23

