import ServiceFee from '../models/ServiceFee.js';

export async function getSmsFeeForAgent(agentId) {
  const serviceName = 'SMS';
  const serviceCode = 'SMS';

  const fee = await ServiceFee.findOne({
    where: {
      agentId: agentId?.toString(),
      serviceName,
      serviceCode,
      fee_type: 'AMOUNT',
    },
    order: [['date', 'DESC']],
  });

  if (fee && fee.fee_amount > 0) {
    return Number(fee.fee_amount);
  }

  return 15;
}
