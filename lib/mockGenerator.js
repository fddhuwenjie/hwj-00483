function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomFloat(min, max) {
  return Math.random() * (max - min) + min;
}

function randomString(length) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(randomInt(0, chars.length - 1));
  }
  return result;
}

function randomEmail() {
  const domains = ['example.com', 'test.org', 'mail.net', 'gmail.com', 'yahoo.com'];
  return `${randomString(8)}@${domains[randomInt(0, domains.length - 1)]}`;
}

function randomUrl() {
  const protocols = ['http', 'https'];
  const domains = ['example.com', 'test.org', 'api.io', 'service.net'];
  return `${protocols[randomInt(0, protocols.length - 1)]}://${domains[randomInt(0, domains.length - 1)]}/${randomString(10)}`;
}

function randomDate() {
  const start = new Date(2020, 0, 1);
  const end = new Date(2025, 11, 31);
  const date = new Date(start.getTime() + Math.random() * (end.getTime() - start.getTime()));
  return date.toISOString().split('T')[0];
}

function randomDateTime() {
  const start = new Date(2020, 0, 1);
  const end = new Date(2025, 11, 31);
  const date = new Date(start.getTime() + Math.random() * (end.getTime() - start.getTime()));
  return date.toISOString();
}

function randomUUID() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

function randomBoolean() {
  return Math.random() > 0.5;
}

function generateString(schema) {
  if (schema.enum && schema.enum.length > 0) {
    return schema.enum[randomInt(0, schema.enum.length - 1)];
  }
  
  if (schema.pattern) {
    return generateStringFromPattern(schema.pattern);
  }
  
  const minLength = schema.minLength || 1;
  const maxLength = schema.maxLength || 50;
  const length = randomInt(minLength, maxLength);
  
  if (schema.format) {
    switch (schema.format) {
      case 'email':
        return randomEmail();
      case 'url':
        return randomUrl();
      case 'date':
        return randomDate();
      case 'date-time':
        return randomDateTime();
      case 'uuid':
        return randomUUID();
      case 'password':
        return randomString(Math.max(length, 8));
      case 'hostname':
        return `${randomString(5)}.${randomString(3)}`;
      case 'ipv4':
        return `${randomInt(0, 255)}.${randomInt(0, 255)}.${randomInt(0, 255)}.${randomInt(0, 255)}`;
      default:
        return randomString(length);
    }
  }
  
  return randomString(length);
}

function generateStringFromPattern(pattern) {
  const simplifiedPatterns = {
    '^[a-zA-Z0-9_.-]{3,20}$': () => {
      const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_.-';
      const length = randomInt(3, 20);
      let result = '';
      for (let i = 0; i < length; i++) {
        result += chars.charAt(randomInt(0, chars.length - 1));
      }
      return result;
    },
    '^\\+?[\\d\\s-]{10,20}$': () => {
      const length = randomInt(10, 20);
      const chars = '0123456789 -+';
      let result = '';
      for (let i = 0; i < length; i++) {
        result += chars.charAt(randomInt(0, chars.length - 1));
      }
      return result;
    }
  };
  
  if (simplifiedPatterns[pattern]) {
    return simplifiedPatterns[pattern]();
  }
  
  return randomString(10);
}

function generateNumber(schema) {
  const minimum = schema.minimum !== undefined ? schema.minimum : 0;
  const maximum = schema.maximum !== undefined ? schema.maximum : 1000;
  const exclusiveMin = schema.exclusiveMinimum ? 1 : 0;
  const exclusiveMax = schema.exclusiveMaximum ? 1 : 0;
  
  if (schema.enum && schema.enum.length > 0) {
    return schema.enum[randomInt(0, schema.enum.length - 1)];
  }
  
  if (schema.format === 'int64' || schema.format === 'int32' || schema.type === 'integer') {
    return randomInt(minimum + exclusiveMin, maximum - exclusiveMax);
  }
  
  if (schema.format === 'float' || schema.format === 'double') {
    return parseFloat(randomFloat(minimum + exclusiveMin, maximum - exclusiveMax).toFixed(2));
  }
  
  return randomInt(minimum + exclusiveMin, maximum - exclusiveMax);
}

function generateArray(schema, ignoreExample = false) {
  const minItems = schema.minItems || 0;
  const maxItems = schema.maxItems || 10;
  const length = randomInt(minItems, maxItems);
  
  const result = [];
  for (let i = 0; i < length; i++) {
    result.push(generateFromSchema(schema.items || {}, false, ignoreExample));
  }
  return result;
}

function generateObject(schema, ensureAllRequired = false, ignoreExample = false) {
  const result = {};
  const properties = schema.properties || {};
  const required = schema.required || [];
  
  for (const propName in properties) {
    const propSchema = properties[propName];
    const isNestedObject = propSchema.type === 'object' || propSchema.$ref;
    const isRequired = required.includes(propName);
    
    if (ensureAllRequired || isRequired || isNestedObject || Math.random() > 0.3) {
      result[propName] = generateFromSchema(propSchema, ensureAllRequired, ignoreExample);
    }
  }
  
  for (const reqProp of required) {
    if (result[reqProp] === undefined) {
      result[reqProp] = generateFromSchema(properties[reqProp] || {}, ensureAllRequired, ignoreExample);
    }
  }
  
  return result;
}

function generateFromSchema(schema, ensureRequired = false, ignoreExample = false) {
  if (!schema) return null;
  
  if (!ignoreExample && schema.example !== undefined) {
    return schema.example;
  }
  
  if (schema.default !== undefined) {
    return schema.default;
  }
  
  const type = schema.type || 'object';
  
  switch (type) {
    case 'string':
      return generateString(schema);
    case 'integer':
    case 'number':
      return generateNumber(schema);
    case 'boolean':
      return randomBoolean();
    case 'array':
      return generateArray(schema, ignoreExample);
    case 'object':
      return generateObject(schema, ensureRequired, ignoreExample);
    case 'null':
      return null;
    default:
      return generateObject(schema, ensureRequired, ignoreExample);
  }
}

function generateInvalidString(schema) {
  if (schema.enum && schema.enum.length > 0) {
    const invalidValues = ['invalid_enum_value', 'wrong', 'not_in_list'];
    return invalidValues[randomInt(0, invalidValues.length - 1)];
  }
  
  if (schema.minLength && schema.minLength > 0) {
    return randomString(schema.minLength - 1);
  }
  
  if (schema.maxLength) {
    return randomString(schema.maxLength + 10);
  }
  
  if (schema.pattern) {
    return '!@#$%^&*()';
  }
  
  if (schema.format === 'email') {
    return 'not-an-email';
  }
  
  if (schema.format === 'url') {
    return 'not-a-url';
  }
  
  if (schema.format === 'date') {
    return 'not-a-date';
  }
  
  return '';
}

function generateInvalidNumber(schema) {
  if (schema.minimum !== undefined) {
    return schema.minimum - 100;
  }
  
  if (schema.maximum !== undefined) {
    return schema.maximum + 100;
  }
  
  if (schema.enum && schema.enum.length > 0) {
    return 999999;
  }
  
  return -999;
}

function generateInvalidArray(schema) {
  if (schema.minItems !== undefined && schema.minItems > 0) {
    return [];
  }
  
  if (schema.maxItems !== undefined) {
    const result = [];
    for (let i = 0; i < schema.maxItems + 10; i++) {
      result.push(generateFromSchema(schema.items || {}));
    }
    return result;
  }
  
  return 'not-an-array';
}

function generateInvalidObject(schema) {
  const required = schema.required || [];
  const result = generateObject(schema);
  
  if (required.length > 0) {
    const propToRemove = required[randomInt(0, required.length - 1)];
    delete result[propToRemove];
  }
  
  return result;
}

function generateInvalidFromSchema(schema) {
  if (!schema) return null;
  
  const type = schema.type || 'object';
  
  switch (type) {
    case 'string':
      return generateInvalidString(schema);
    case 'integer':
    case 'number':
      return generateInvalidNumber(schema);
    case 'array':
      return generateInvalidArray(schema);
    case 'object':
      return generateInvalidObject(schema);
    default:
      return null;
  }
}

function generateParameterValue(parameter) {
  return generateFromSchema(parameter.schema || {});
}

function generateInvalidParameterValue(parameter) {
  return generateInvalidFromSchema(parameter.schema || {});
}

function generatePathParams(pathParameters) {
  const params = {};
  for (const param of pathParameters) {
    params[param.name] = generateParameterValue(param);
  }
  return params;
}

function generateQueryParams(queryParameters, requiredOnly = false) {
  const params = {};
  for (const param of queryParameters) {
    if (!requiredOnly || param.required) {
      params[param.name] = generateParameterValue(param);
    }
  }
  return params;
}

function substitutePathParams(path, params) {
  let result = path;
  for (const key in params) {
    result = result.replace(`{${key}}`, params[key]);
  }
  return result;
}

module.exports = {
  generateFromSchema,
  generateInvalidFromSchema,
  generateParameterValue,
  generateInvalidParameterValue,
  generatePathParams,
  generateQueryParams,
  substitutePathParams,
  generateString,
  generateNumber,
  generateArray,
  generateObject
};
