import dotenv from "dotenv";
import axios from "axios";
import logger from "../utils/logger.js";
import { insertLogs, updateLogs } from "../utils/logsData.js";
import { Chargeback } from "../utils/helper.js";

dotenv.config();

const PINDO_API_URL = process.env.PINDO_API_URL;
const PINDO_AUTH_TOKEN = process.env.PINDO_AUTH_TOKEN;

const makePindoRequest = async (config) => {
  try {
    config.headers = {
      ...config.headers,
      'Authorization': PINDO_AUTH_TOKEN,
      'Content-Type': 'application/json'
    };

    const response = await axios.request(config);

    logger.info(`Pindo API request successful`, {
      status: response.status,
      url: config.url,
      method: config.method
    });

    return response;
  } catch (error) {
    logger.error(`Pindo API request failed`, {
      status: error.response?.status,
      error: error.response?.data || error.message,
      url: config.url
    });
    throw error;
  }
};

export const bulkSmsPaymentServiceForCorporate = async (
  req,
  res,
  response,
  total_amount,
  recipients,
  description,
  senderId,
  smsMessage,
  service_name,
  agent_name,
  agent_id
) => {
  const amount = total_amount;

  const data = JSON.stringify({
    sender: senderId,
    text: smsMessage,
    recipients: recipients
  });

  const config = {
    method: 'post',
    maxBodyLength: Infinity,
    url: PINDO_API_URL + 'bulk',
    data: data
  };

  try {
    const resp = await makePindoRequest(config);

    if (resp.status === 201) {
      const transactionId = response.data.id;
      const thirdpart_status = resp.status;
      const trxId = "";
      const status = "successful";

      await insertLogs(
        transactionId,
        thirdpart_status,
        description,
        amount,
        0,
        agent_id,
        agent_name,
        status,
        service_name,
        trxId,
        senderId,
        null
      );

      return res.status(200).json({
        success: true,
        message: "Bulk SMS sent successfully",
        data: {
          transactionId: response.data.id,
          amount: amount,
          description: description,
        }
      });
    }

    logger.warn("Unexpected success status from Pindo Corporate API", { status: resp.status });
    return res.status(502).json({
      success: false,
      message: "Unexpected response from SMS service provider. Please try again later."
    });

  } catch (error) {
    const transactionId = response.data.id;
    const thirdpart_status = error?.response?.status || 404;
    const trxId = "";
    let token = null;
    const status = "failed";

    await updateLogs(transactionId, status, thirdpart_status, token);
    await Chargeback(transactionId);

    const statusCode = error?.response?.status;
    const errorMessage = error?.response?.data?.message;

    if (statusCode === 400) {
      return res.status(400).json({
        success: false,
        message: errorMessage || "Bad request to SMS service"
      });
    }

    if (statusCode === 401) {
      return res.status(401).json({
        success: false,
        message: "Authentication failed with SMS service. Please check API credentials."
      });
    }

    if (statusCode === 409) {
      return res.status(409).json({
        success: false,
        message: "Unknown sender Id"
      });
    }

    return res.status(500).json({
      success: false,
      message: "Dear client, we're unable to complete your transaction right now. Please try again later",
      error: errorMessage || error.message
    });
  }
};

export const singleSmsPaymentServiceForCorporate = async (
  req,
  res,
  response,
  total_amount,
  recipient,
  description,
  senderId,
  smsMessage,
  service_name,
  agent_name,
  agent_id
) => {
  const amount = total_amount;

  const data = JSON.stringify({
    sender: senderId,
    text: smsMessage,
    to: recipient
  });

  const config = {
    method: 'post',
    maxBodyLength: Infinity,
    url: PINDO_API_URL,
    data: data
  };

  try {
    const resp = await makePindoRequest(config);

    if (resp.status === 201) {
      const transactionId = response.data.id;
      const thirdpart_status = resp.status;
      const trxId = "";
      const status = "successful";

      await insertLogs(
        transactionId,
        thirdpart_status,
        description,
        amount,
        0,
        agent_id,
        agent_name,
        status,
        service_name,
        trxId,
        senderId,
        null
      );

      return res.status(200).json({
        success: true,
        message: "SMS sent successfully",
        data: {
          transactionId: response.data.id,
          amount: amount,
          description: description,
        }
      });
    }

    logger.warn("Unexpected success status from Pindo Corporate Single SMS API", { status: resp.status });
    return res.status(502).json({
      success: false,
      message: "Unexpected response from SMS service provider. Please try again later."
    });

  } catch (error) {
    const transactionId = response.data.id;
    const thirdpart_status = error?.response?.status || 404;
    const trxId = "";
    let token = null;
    const status = "failed";

    logger.error("Pindo Corporate Single SMS API failed", {
      status: thirdpart_status,
      error: error.response?.data || error.message,
      recipient: recipient
    });

    await updateLogs(transactionId, status, thirdpart_status, token);
    await Chargeback(transactionId);

    const statusCode = error?.response?.status;
    const errorMessage = error?.response?.data?.message;

    if (statusCode === 400) {
      return res.status(400).json({
        success: false,
        message: errorMessage || "Bad request to SMS service"
      });
    }

    if (statusCode === 401) {
      return res.status(401).json({
        success: false,
        message: "Authentication failed with SMS service. Please check API credentials."
      });
    }

    if (statusCode === 409) {
      return res.status(409).json({
        success: false,
        message: "Unknown sender Id"
      });
    }

    return res.status(500).json({
      success: false,
      message: "Dear client, we're unable to complete your transaction right now. Please try again later",
      error: errorMessage || error.message
    });
  }
};

export default {
  bulkSmsPaymentServiceForCorporate,
  singleSmsPaymentServiceForCorporate
};
