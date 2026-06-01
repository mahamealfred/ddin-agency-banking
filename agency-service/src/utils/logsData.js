import sequelize from "../db/config.js";
import TransactionStatus from "../models/TransactionStatus.js";
import { format } from "date-fns";
import logger from "./logger.js";

export const insertLogs = async (
  transactionId,
  thirdpart_status,
  description,
  amount,
  customer_charge,
  agent_id,
  agent_name,
  status,
  service_name,
  trxId,
  customerId,
  token
) => {
  try {
    await TransactionStatus.create({
      transactionId,
      thirdpart_status,
      service_name,
      status,
      description,
      amount,
      customer_charge,
      agent_id,
      agent_name,
      transaction_reference: trxId,
      customerId,
      token,
    });
    logger.info(`Log inserted for transactionId: ${transactionId}, status: ${status}`);
  } catch (error) {
    logger.error("Error inserting into logs:", error);
  }
};

export const updateLogs = async (transactionId, status, thirdpart_status, token, description) => {
  try {
    const [updated] = await TransactionStatus.update(
      { transactionId, thirdpart_status, status, token, description },
      { where: { transactionId: transactionId } }
    );
    if (updated > 0) {
      logger.info(`Log updated for transactionId: ${transactionId}, new status: ${status}`);
    } else {
      logger.warn(`No log found to update for transactionId: ${transactionId}`);
    }
  } catch (error) {
    logger.error("Error updating logs:", error);
  }
};

export const selectAllLogs = async (id) => {
  try {
    const results = await TransactionStatus.findAll({
      where: { agent_id: id },
      attributes: [
        "transactionId",
        "agent_name",
        "agent_id",
        "service_name",
        "amount",
        "customer_charge",
        "status",
        "description",
        "token",
        "date",
      ],
      raw: true,
    });

    if (!results || results.length === 0) return [];

    return results.map((row) => {
      const formattedDate = row.date
        ? format(new Date(row.date), "dd/MM/yyyy")
        : null;

      const formattedAmount = `${Number(row.amount).toFixed(2)} Rwf`;

      return {
        id: row.transactionId,
        date: row.date,
        formattedDate,
        processDate: row.date,
        formattedProcessDate: formattedDate,
        amount: Number(row.amount),
        formattedAmount,
        customerCharge: Number(row.customer_charge),
        token: row.token,
        status: row.status,
        description: row.description,
        serviceName: row.service_name,
      };
    });
  } catch (error) {
    logger.error("Error fetching logs:", error.message);
    return [];
  }
};

export const selectTransactionById = async (id) => {
  try {
    const result = await TransactionStatus.findOne({
      where: { transactionId: id },
      attributes: [
        "transactionId",
        "agent_name",
        "agent_id",
        "service_name",
        "amount",
        "customer_charge",
        "status",
        "description",
        "token",
        "date",
      ],
      raw: true,
    });

    if (!result) return null;

    const formattedDate = result.date
      ? format(new Date(result.date), "dd/MM/yyyy")
      : null;

    const formattedAmount = `${Number(result.amount).toFixed(2)} Rwf`;

    return {
      id: result.transactionId,
      date: result.date,
      formattedDate,
      processDate: result.date,
      formattedProcessDate: formattedDate,
      amount: Number(result.amount),
      formattedAmount,
      customerCharge: Number(result.customer_charge),
      status: result.status,
      description: result.description,
      serviceName: result.serviceName
    };
  } catch (error) {
    logger.error("Error fetching logs:", error.message);
    return null;
  }
};

export const selectTransactions = async () => {
  try {
    const result = await TransactionStatus.findAll({
      attributes: [
        "transactionId",
        "agent_name",
        "agent_id",
        "service_name",
        "amount",
        "customer_charge",
        "status",
        "description",
        "token",
        "date",
      ],
      raw: true,
    });

    if (!result) return null;

    const formattedDate = result.date
      ? format(new Date(result.date), "dd/MM/yyyy")
      : null;

    const formattedAmount = `${Number(result.amount).toFixed(2)} Rwf`;

    return {
      id: result.transactionId,
      date: result.date,
      formattedDate,
      processDate: result.date,
      formattedProcessDate: formattedDate,
      amount: Number(result.amount),
      formattedAmount,
      customerCharge: Number(result.customer_charge),
      status: result.status,
      description: result.description,
      serviceName: result.serviceName
    };
  } catch (error) {
    logger.error("Error fetching logs:", error.message);
    return null;
  }
};

export const insertInBulkServicePayment = async (
  service_name,
  agent_name,
  amount,
  successCount,
  failureCount,
  description,
  status
) => {
  try {
    await sequelize.query(
      "INSERT INTO bulkservicepaymentresults (service_name, agent_name, amount, successCount, failureCount, description, status) VALUES (?, ?, ?, ?, ?, ?, ?)",
      {
        replacements: [
          service_name,
          agent_name,
          amount,
          successCount,
          failureCount,
          description,
          status,
        ],
      }
    );
  } catch (error) {
    logger.error("Error inserting bulk service payment:", error.message);
  }
};

export const updateTransfersTable = async (description, id) => {
  try {
    const [results] = await sequelize.query(
      "UPDATE transfers SET description = ? WHERE id = ?",
      {
        replacements: [description, id]
      }
    );

    const affectedRows = results.affectedRows;
    return affectedRows > 0;
  } catch (error) {
    logger.error("Failed to update transfers table:", error.message);
    return false;
  }
};

export const insertTransaction = async (
  transactionId,
  amount,
  customerId,
  agent_id,
  agent_name,
  billerCode,
  status,
  requestId,
  description
) => {
  try {
    await Transaction.create({
      transactionId,
      amount,
      customerId,
      agent_id,
      agent_name,
      billerCode,
      status,
      requestId,
      description,
    });
  } catch (error) {
    logger.error("Error inserting into transactions:", error.message);
  }
};
