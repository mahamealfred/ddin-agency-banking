import express from "express";
import { getCustomerDetails, getEcoBankAccountBalance, validateExpressCashToken, validateIdentity } from "../controllers/account-controller.js";
import { executeBillerPayment, executeBillPaymentEcoBank, getAllAgentTransactions, getBillerDetails, getBillerList, getBillers, getBillPaymentFee, getEcobankAirtimeBillers, getTransactionsById, validateBillEcobank, validateBiller } from "../controllers/payment-controller.js";
import { executeEcoCashIn, executeEcoCashOut, executeEcoCashOutExpressCashToken, openAccount } from "../controllers/banking-controller.js";
import { loadTariffs } from "../utils/loadTariffs.js";
import { ddinPindoBulkSmsPaymentForCorporate, ddinPindoSingleSmsPaymentForCorporate } from "../controllers/smsController.js";
import { advancedTransactionLimiter } from "../middleware/advancedTransactionLimiter.js";
import { advancedTransactionLimiterforSMS } from "../middleware/advancedTransactionLimiterforSMS.js";

const router = express.Router();

router.get("/thirdpartyagency/services/getbalance", getEcoBankAccountBalance);
router.post("/thirdpartyagency/services/validateidentity", validateIdentity);
router.post("/thirdpartyagency/services/getcustomerdetails", getCustomerDetails);
router.post("/thirdpartyagency/services/validate/cash-token", validateExpressCashToken);

router.post("/thirdpartyagency/services/account-openning", openAccount);
router.post("/thirdpartyagency/services/execute/cash-in", executeEcoCashIn);
router.post("/thirdpartyagency/services/execute/withdraw", executeEcoCashOut);
router.post("/thirdpartyagency/services/execute/redeemtoken", executeEcoCashOutExpressCashToken);

router.post("/thirdpartyagency/services/validate/biller", validateBiller);
router.post("/thirdpartyagency/services/execute/bill-payment", advancedTransactionLimiter(), executeBillerPayment);

router.post("/thirdpartyagency/services/execute/bulk-sms", advancedTransactionLimiterforSMS(), ddinPindoBulkSmsPaymentForCorporate);
router.post("/thirdpartyagency/services/execute/single-sms", advancedTransactionLimiterforSMS(), ddinPindoSingleSmsPaymentForCorporate);

router.post("/eco/services/validate/biller", validateBillEcobank);
router.post("/eco/services/biller-details", getBillerDetails);
router.get("/eco/services/agent-billers", getBillers);
router.get("/eco/services/airtime-billers", getEcobankAirtimeBillers);
router.post("/eco/services/bill-payment-fee", getBillPaymentFee);
router.post("/eco/services/execute-bill-payment", executeBillPaymentEcoBank);

router.get("/thirdpartyagency/services/billers/details", getBillerList);

router.get("/thirdpartyagency/services/transaction/details/:id", getTransactionsById);
router.get("/thirdpartyagency/services/transactions/history", getAllAgentTransactions);

router.get("/thirdpartyagency/services/tariffs/bill", async (req, res) => {
  const { type } = req.query;
  const tariffs = await loadTariffs();

  if (!type) {
    return res.status(400).json({
      success: false,
      message: "Missing required query parameter: type"
    });
  }

  const matchingTariffs = tariffs.billPayment.filter(t => {
    return t.transaction_type && t.transaction_type.toLowerCase() === type.toLowerCase();
  });

  if (matchingTariffs.length > 0) {
    return res.json({ success: true, data: matchingTariffs });
  }

  return res.status(404).json({ success: false, message: "Tariff type not found" });
});

export default router;
