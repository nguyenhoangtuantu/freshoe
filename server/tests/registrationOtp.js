require('dotenv').config({ path: require('node:path').join(__dirname, '../.env') });
const { randomInt } = require('node:crypto');
const { hashOtp } = require('../utils/otp');

// Replace only the hash in the test user's existing challenge.
module.exports = async function setRegistrationOtp(prisma, email) {
  const otp = String(randomInt(100000, 1000000));
  await prisma.emailOtp.update({
    where: { email_purpose: { email: email.toLowerCase(), purpose: 'registration' } },
    data: { otpHash: hashOtp(otp) },
  });
  return otp;
};
