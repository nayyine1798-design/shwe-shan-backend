const { corsHeaders, handleOptions } = require('../lib/_db');

exports.handler = async (event) => {
  const opt = handleOptions(event);
  if (opt) return opt;

  const uid = ((event.queryStringParameters && event.queryStringParameters.uid) || 'user_001').trim();
  return {
    statusCode: 200,
    headers: corsHeaders,
    body: JSON.stringify({ ok: true, uid, test: 'lib-ok' })
  };
};
