export default {
  __version: '7.2.17',
  'hydrator-Wish-full-false': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError) {
    // compiled hydrator for entity Wish ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
      if (data.name === null) {
        entity.name = null;
      } else if (typeof data.name !== 'undefined') {
        entity.name = data.name;
      }
      if (data.city === null) {
        entity.city = null;
      } else if (typeof data.city !== 'undefined') {
        entity.city = data.city;
      }
      if (data.map === null) {
        entity.map = null;
      } else if (typeof data.map !== 'undefined') {
        entity.map = data.map;
      }
    }
  },
  'hydrator-Wish-full-true': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError) {
    // compiled hydrator for entity Wish ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
      if (data.name === null) {
        entity.name = null;
      } else if (typeof data.name !== 'undefined') {
        entity.name = data.name;
      }
      if (data.city === null) {
        entity.city = null;
      } else if (typeof data.city !== 'undefined') {
        entity.city = data.city;
      }
      if (data.map === null) {
        entity.map = null;
      } else if (typeof data.map !== 'undefined') {
        entity.map = data.map;
      }
    }
  },
  'comparator-Wish': function(compareArrays, compareBooleans, compareBuffers, compareObjects, equals) {
    // compiled comparator for entity Wish
    return function(last, current, options) {
      const diff = {};
      if (current.id === null && last.id === undefined) {
        diff.id = current.id;
      } else if (current.id == null && last.id == null) {
    
      } else if ((current.id != null && last.id == null) || (current.id == null && last.id != null)) {
        diff.id = current.id;
      } else if (!equals(last.id, current.id)) {
        diff.id = current.id;
      }
    
      if (current.name === null && last.name === undefined) {
        diff.name = current.name;
      } else if (current.name == null && last.name == null) {
    
      } else if ((current.name != null && last.name == null) || (current.name == null && last.name != null)) {
        diff.name = current.name;
      } else if (last.name !== current.name) {
        diff.name = current.name;
      }
    
      if (current.city === null && last.city === undefined) {
        diff.city = current.city;
      } else if (current.city == null && last.city == null) {
    
      } else if ((current.city != null && last.city == null) || (current.city == null && last.city != null)) {
        diff.city = current.city;
      } else if (last.city !== current.city) {
        diff.city = current.city;
      }
    
      if (current.map === null && last.map === undefined) {
        diff.map = current.map;
      } else if (current.map == null && last.map == null) {
    
      } else if ((current.map != null && last.map == null) || (current.map == null && last.map != null)) {
        diff.map = current.map;
      } else if (last.map !== current.map) {
        diff.map = current.map;
      }
    
    if (options?.includeInverseSides) {
    }
      return diff;
    }
  },
  'snapshotGenerator-Wish': function(clone, cloneEmbeddable) {
    return function(entity) {
      const ret = {};
      if (typeof entity.id !== 'undefined') {
        ret.id = clone(entity.id);
      }
    
      if (typeof entity.name !== 'undefined') {
        ret.name = entity.name;
      }
    
      if (typeof entity.city !== 'undefined') {
        ret.city = entity.city;
      }
    
      if (typeof entity.map !== 'undefined') {
        ret.map = entity.map;
      }
    
      return ret;
    }
  },
  'resultMapper-Wish': function(PolymorphicRef) {
    // compiled mapper for entity Wish
    return function(result) {
      const ret = {};
      const mapped = {};
      if (typeof result.id !== 'undefined') {
        ret.id = result.id;
        mapped.id = true;
      }
      if (typeof result.name !== 'undefined') {
        ret.name = result.name;
        mapped.name = true;
      }
      if (typeof result.city !== 'undefined') {
        ret.city = result.city;
        mapped.city = true;
      }
      if (typeof result.map !== 'undefined') {
        ret.map = result.map;
        mapped.map = true;
      }
      for (let k in result) { if (Object.hasOwn(result, k) && !mapped[k] && ret[k] === undefined) ret[k] = result[k]; }
      return ret;
    }
  },
  'hydrator-Wish-reference-false': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError) {
    // compiled hydrator for entity Wish ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
    }
  },
  'hydrator-Wish-reference-true': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError) {
    // compiled hydrator for entity Wish ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
    }
  },
  'pkGetter-Wish': function(isEntityOrRef) {
    // compiled pk getter for entity Wish
    return function(entity) {
      return entity.id;
    }
  },
  'pkGetterConverted-Wish': function(isEntityOrRef) {
    // compiled pk getter (with converted custom types) for entity Wish
    return function(entity) {
      return entity.id;
    }
  },
  'pkSerializer-Wish': function(isEntityOrRef, getCompositeKeyValue, getPrimaryKeyHash) {
    // compiled pk serializer for entity Wish
    return function(entity) {
      return '' + entity.id;
    }
  },
  'hydrator-Share-full-false': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError, ______11, ______12, prop_expense_13, syncSnapshot, ______14, ______15, convertToJSValue_extra, convertToDatabaseValue_extra) {
    // compiled hydrator for entity Share ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
      if (data.expense === null) {
        entity.expense = null;
      } else if (typeof data.expense !== 'undefined') {
        if (isPrimaryKey(data.expense, true)) {
          entity.expense = factory.createReference(______11, data.expense, { merge: true, convertCustomTypes, normalizeAccessors, schema });
        } else if (data.expense && typeof data.expense === 'object') {
          entity.expense = factory.create(______12, data.expense, { initialized: true, merge: true, newEntity, convertCustomTypes, normalizeAccessors, schema });
        }
      }
      if (!newEntity && data.expense != null && entity.expense) {
        syncSnapshot(entity, prop_expense_13, Reference.unwrapReference(entity.expense));
      }
      if (data.member === null) {
        entity.member = null;
      } else if (typeof data.member !== 'undefined') {
        if (isPrimaryKey(data.member, true)) {
          entity.member = factory.createReference(______14, data.member, { merge: true, convertCustomTypes, normalizeAccessors, schema });
        } else if (data.member && typeof data.member === 'object') {
          entity.member = factory.create(______15, data.member, { initialized: true, merge: true, newEntity, convertCustomTypes, normalizeAccessors, schema });
        }
      }
      if (data.extra === null) {
        entity.extra = null;
      } else if (typeof data.extra !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_extra(data.extra);
          data.extra = convertToDatabaseValue_extra(value);
          entity.extra = value;
        } else {
          entity.extra = data.extra;
        }
      }
      if (data.extraCurrency === null) {
        entity.extraCurrency = null;
      } else if (typeof data.extraCurrency !== 'undefined') {
        entity.extraCurrency = data.extraCurrency;
      }
    }
  },
  'hydrator-Share-full-true': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError, ______19, ______20, prop_expense_21, syncSnapshot, ______22, ______23, convertToJSValue_extra, convertToDatabaseValue_extra) {
    // compiled hydrator for entity Share ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
      if (data.expense === null) {
        entity.expense = null;
      } else if (typeof data.expense !== 'undefined') {
        if (isPrimaryKey(data.expense, true)) {
          entity.expense = factory.createReference(______19, data.expense, { merge: true, convertCustomTypes, normalizeAccessors, schema });
        } else if (data.expense && typeof data.expense === 'object') {
          entity.expense = factory.create(______20, data.expense, { initialized: true, merge: true, newEntity, convertCustomTypes, normalizeAccessors, schema });
        }
      }
      if (!newEntity && data.expense != null && entity.expense) {
        syncSnapshot(entity, prop_expense_21, Reference.unwrapReference(entity.expense));
      }
      if (data.member === null) {
        entity.member = null;
      } else if (typeof data.member !== 'undefined') {
        if (isPrimaryKey(data.member, true)) {
          entity.member = factory.createReference(______22, data.member, { merge: true, convertCustomTypes, normalizeAccessors, schema });
        } else if (data.member && typeof data.member === 'object') {
          entity.member = factory.create(______23, data.member, { initialized: true, merge: true, newEntity, convertCustomTypes, normalizeAccessors, schema });
        }
      }
      if (data.extra === null) {
        entity.extra = null;
      } else if (typeof data.extra !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_extra(data.extra);
          data.extra = convertToDatabaseValue_extra(value);
          entity.extra = value;
        } else {
          entity.extra = data.extra;
        }
      }
      if (data.extraCurrency === null) {
        entity.extraCurrency = null;
      } else if (typeof data.extraCurrency !== 'undefined') {
        entity.extraCurrency = data.extraCurrency;
      }
    }
  },
  'comparator-Share': function(compareArrays, compareBooleans, compareBuffers, compareObjects, equals) {
    // compiled comparator for entity Share
    return function(last, current, options) {
      const diff = {};
      if (current.id === null && last.id === undefined) {
        diff.id = current.id;
      } else if (current.id == null && last.id == null) {
    
      } else if ((current.id != null && last.id == null) || (current.id == null && last.id != null)) {
        diff.id = current.id;
      } else if (!equals(last.id, current.id)) {
        diff.id = current.id;
      }
    
      if (current.expense === null && last.expense === undefined) {
        diff.expense = current.expense;
      } else if (current.expense == null && last.expense == null) {
    
      } else if ((current.expense != null && last.expense == null) || (current.expense == null && last.expense != null)) {
        diff.expense = current.expense;
      } else if (!equals(last.expense, current.expense)) {
        diff.expense = current.expense;
      }
    
      if (current.member === null && last.member === undefined) {
        diff.member = current.member;
      } else if (current.member == null && last.member == null) {
    
      } else if ((current.member != null && last.member == null) || (current.member == null && last.member != null)) {
        diff.member = current.member;
      } else if (!equals(last.member, current.member)) {
        diff.member = current.member;
      }
    
      if (current.extra === null && last.extra === undefined) {
        diff.extra = current.extra;
      } else if (current.extra == null && last.extra == null) {
    
      } else if ((current.extra != null && last.extra == null) || (current.extra == null && last.extra != null)) {
        diff.extra = current.extra;
      } else if (last.extra !== current.extra) {
        diff.extra = current.extra;
      }
    
      if (current.extraCurrency === null && last.extraCurrency === undefined) {
        diff.extraCurrency = current.extraCurrency;
      } else if (current.extraCurrency == null && last.extraCurrency == null) {
    
      } else if ((current.extraCurrency != null && last.extraCurrency == null) || (current.extraCurrency == null && last.extraCurrency != null)) {
        diff.extraCurrency = current.extraCurrency;
      } else if (last.extraCurrency !== current.extraCurrency) {
        diff.extraCurrency = current.extraCurrency;
      }
    
    if (options?.includeInverseSides) {
    }
      return diff;
    }
  },
  'snapshotGenerator-Share': function(clone, cloneEmbeddable, toArray, EntityIdentifier, convertToDatabaseValue_extra) {
    return function(entity) {
      const ret = {};
      if (typeof entity.id !== 'undefined') {
        ret.id = clone(entity.id);
      }
    
      if (typeof entity.expense !== 'undefined') {
        if (entity.expense === null) {
          ret.expense = null;
        } else if (entity.expense?.__helper.__identifier && !entity.expense.__helper.hasPrimaryKey()) {
          ret.expense = entity.expense?.__helper.__identifier;
        } else if (typeof entity.expense !== 'undefined') {
          ret.expense = toArray(entity.expense.__helper.getPrimaryKey(true));
        }
      }
    
      if (typeof entity.member !== 'undefined') {
        if (entity.member === null) {
          ret.member = null;
        } else if (entity.member?.__helper.__identifier && !entity.member.__helper.hasPrimaryKey()) {
          ret.member = entity.member?.__helper.__identifier;
        } else if (typeof entity.member !== 'undefined') {
          ret.member = toArray(entity.member.__helper.getPrimaryKey(true));
        }
      }
    
      if (typeof entity.extra !== 'undefined') {
        ret.extra = convertToDatabaseValue_extra(entity.extra);
      }
    
      if (typeof entity.extraCurrency !== 'undefined') {
        ret.extraCurrency = entity.extraCurrency;
      }
    
      return ret;
    }
  },
  'resultMapper-Share': function(PolymorphicRef) {
    // compiled mapper for entity Share
    return function(result) {
      const ret = {};
      const mapped = {};
      if (typeof result['代號'] !== 'undefined') {
        ret.id = result['代號'];
        mapped['代號'] = true;
      }
      if (typeof result['消費'] !== 'undefined') {
        ret.expense = result['消費'];
        mapped['消費'] = true;
      }
      if (typeof result['成員'] !== 'undefined') {
        ret.member = result['成員'];
        mapped['成員'] = true;
      }
      if (typeof result['多出'] !== 'undefined') {
        ret.extra = result['多出'];
        mapped['多出'] = true;
      }
      if (typeof result['多出的幣別'] !== 'undefined') {
        ret.extraCurrency = result['多出的幣別'];
        mapped['多出的幣別'] = true;
      }
      for (let k in result) { if (Object.hasOwn(result, k) && !mapped[k] && ret[k] === undefined) ret[k] = result[k]; }
      return ret;
    }
  },
  'hydrator-Share-reference-false': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError) {
    // compiled hydrator for entity Share ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
    }
  },
  'hydrator-Share-reference-true': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError) {
    // compiled hydrator for entity Share ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
    }
  },
  'pkGetter-Share': function(isEntityOrRef) {
    // compiled pk getter for entity Share
    return function(entity) {
      return entity.id;
    }
  },
  'pkGetterConverted-Share': function(isEntityOrRef) {
    // compiled pk getter (with converted custom types) for entity Share
    return function(entity) {
      return entity.id;
    }
  },
  'pkSerializer-Share': function(isEntityOrRef, getCompositeKeyValue, getPrimaryKeyHash) {
    // compiled pk serializer for entity Share
    return function(entity) {
      return '' + entity.id;
    }
  },
  'hydrator-Settlement-full-false': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError, ______29, ______30, prop_repayment_31, syncSnapshot, convertToJSValue_date, convertToDatabaseValue_date, convertToJSValue_amount, convertToDatabaseValue_amount) {
    // compiled hydrator for entity Settlement ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
      if (data.repayment === null) {
        entity.repayment = null;
      } else if (typeof data.repayment !== 'undefined') {
        if (isPrimaryKey(data.repayment, true)) {
          entity.repayment = factory.createReference(______29, data.repayment, { merge: true, convertCustomTypes, normalizeAccessors, schema });
        } else if (data.repayment && typeof data.repayment === 'object') {
          entity.repayment = factory.create(______30, data.repayment, { initialized: true, merge: true, newEntity, convertCustomTypes, normalizeAccessors, schema });
        }
      }
      if (!newEntity && data.repayment != null && entity.repayment) {
        syncSnapshot(entity, prop_repayment_31, Reference.unwrapReference(entity.repayment));
      }
      if (data.date === null) {
        entity.date = null;
      } else if (typeof data.date !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_date(data.date);
          entity.date = value;
        } else {
          entity.date = data.date;
        }
      }
      if (data.item === null) {
        entity.item = null;
      } else if (typeof data.item !== 'undefined') {
        entity.item = data.item;
      }
      if (data.amount === null) {
        entity.amount = null;
      } else if (typeof data.amount !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_amount(data.amount);
          data.amount = convertToDatabaseValue_amount(value);
          entity.amount = value;
        } else {
          entity.amount = data.amount;
        }
      }
      if (data.currency === null) {
        entity.currency = null;
      } else if (typeof data.currency !== 'undefined') {
        entity.currency = data.currency;
      }
    }
  },
  'hydrator-Settlement-full-true': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError, ______37, ______38, prop_repayment_39, syncSnapshot, convertToJSValue_date, convertToDatabaseValue_date, convertToJSValue_amount, convertToDatabaseValue_amount) {
    // compiled hydrator for entity Settlement ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
      if (data.repayment === null) {
        entity.repayment = null;
      } else if (typeof data.repayment !== 'undefined') {
        if (isPrimaryKey(data.repayment, true)) {
          entity.repayment = factory.createReference(______37, data.repayment, { merge: true, convertCustomTypes, normalizeAccessors, schema });
        } else if (data.repayment && typeof data.repayment === 'object') {
          entity.repayment = factory.create(______38, data.repayment, { initialized: true, merge: true, newEntity, convertCustomTypes, normalizeAccessors, schema });
        }
      }
      if (!newEntity && data.repayment != null && entity.repayment) {
        syncSnapshot(entity, prop_repayment_39, Reference.unwrapReference(entity.repayment));
      }
      if (data.date === null) {
        entity.date = null;
      } else if (typeof data.date !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_date(data.date);
          entity.date = value;
        } else {
          entity.date = data.date;
        }
      }
      if (data.item === null) {
        entity.item = null;
      } else if (typeof data.item !== 'undefined') {
        entity.item = data.item;
      }
      if (data.amount === null) {
        entity.amount = null;
      } else if (typeof data.amount !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_amount(data.amount);
          data.amount = convertToDatabaseValue_amount(value);
          entity.amount = value;
        } else {
          entity.amount = data.amount;
        }
      }
      if (data.currency === null) {
        entity.currency = null;
      } else if (typeof data.currency !== 'undefined') {
        entity.currency = data.currency;
      }
    }
  },
  'comparator-Settlement': function(compareArrays, compareBooleans, compareBuffers, compareObjects, equals) {
    // compiled comparator for entity Settlement
    return function(last, current, options) {
      const diff = {};
      if (current.id === null && last.id === undefined) {
        diff.id = current.id;
      } else if (current.id == null && last.id == null) {
    
      } else if ((current.id != null && last.id == null) || (current.id == null && last.id != null)) {
        diff.id = current.id;
      } else if (!equals(last.id, current.id)) {
        diff.id = current.id;
      }
    
      if (current.repayment === null && last.repayment === undefined) {
        diff.repayment = current.repayment;
      } else if (current.repayment == null && last.repayment == null) {
    
      } else if ((current.repayment != null && last.repayment == null) || (current.repayment == null && last.repayment != null)) {
        diff.repayment = current.repayment;
      } else if (!equals(last.repayment, current.repayment)) {
        diff.repayment = current.repayment;
      }
    
      if (current.date === null && last.date === undefined) {
        diff.date = current.date;
      } else if (current.date == null && last.date == null) {
    
      } else if ((current.date != null && last.date == null) || (current.date == null && last.date != null)) {
        diff.date = current.date;
      } else if (last.date !== current.date) {
        diff.date = current.date;
      }
    
      if (current.item === null && last.item === undefined) {
        diff.item = current.item;
      } else if (current.item == null && last.item == null) {
    
      } else if ((current.item != null && last.item == null) || (current.item == null && last.item != null)) {
        diff.item = current.item;
      } else if (last.item !== current.item) {
        diff.item = current.item;
      }
    
      if (current.amount === null && last.amount === undefined) {
        diff.amount = current.amount;
      } else if (current.amount == null && last.amount == null) {
    
      } else if ((current.amount != null && last.amount == null) || (current.amount == null && last.amount != null)) {
        diff.amount = current.amount;
      } else if (last.amount !== current.amount) {
        diff.amount = current.amount;
      }
    
      if (current.currency === null && last.currency === undefined) {
        diff.currency = current.currency;
      } else if (current.currency == null && last.currency == null) {
    
      } else if ((current.currency != null && last.currency == null) || (current.currency == null && last.currency != null)) {
        diff.currency = current.currency;
      } else if (last.currency !== current.currency) {
        diff.currency = current.currency;
      }
    
    if (options?.includeInverseSides) {
    }
      return diff;
    }
  },
  'snapshotGenerator-Settlement': function(clone, cloneEmbeddable, toArray, EntityIdentifier, convertToDatabaseValue_date, convertToDatabaseValue_amount) {
    return function(entity) {
      const ret = {};
      if (typeof entity.id !== 'undefined') {
        ret.id = clone(entity.id);
      }
    
      if (typeof entity.repayment !== 'undefined') {
        if (entity.repayment === null) {
          ret.repayment = null;
        } else if (entity.repayment?.__helper.__identifier && !entity.repayment.__helper.hasPrimaryKey()) {
          ret.repayment = entity.repayment?.__helper.__identifier;
        } else if (typeof entity.repayment !== 'undefined') {
          ret.repayment = toArray(entity.repayment.__helper.getPrimaryKey(true));
        }
      }
    
      if (typeof entity.date !== 'undefined') {
        ret.date = convertToDatabaseValue_date(entity.date);
      }
    
      if (typeof entity.item !== 'undefined') {
        ret.item = entity.item;
      }
    
      if (typeof entity.amount !== 'undefined') {
        ret.amount = convertToDatabaseValue_amount(entity.amount);
      }
    
      if (typeof entity.currency !== 'undefined') {
        ret.currency = entity.currency;
      }
    
      return ret;
    }
  },
  'resultMapper-Settlement': function(PolymorphicRef, convertDateToJSValue) {
    // compiled mapper for entity Settlement
    return function(result) {
      const ret = {};
      const mapped = {};
      if (typeof result['代號'] !== 'undefined') {
        ret.id = result['代號'];
        mapped['代號'] = true;
      }
      if (typeof result['還錢'] !== 'undefined') {
        ret.repayment = result['還錢'];
        mapped['還錢'] = true;
      }
      if (typeof result['日期'] !== 'undefined') {
        ret.date = result['日期'] instanceof Date ? convertDateToJSValue(result['日期']) : result['日期'];
        mapped['日期'] = true;
      }
      if (typeof result['項目'] !== 'undefined') {
        ret.item = result['項目'];
        mapped['項目'] = true;
      }
      if (typeof result['金額'] !== 'undefined') {
        ret.amount = result['金額'];
        mapped['金額'] = true;
      }
      if (typeof result['幣別'] !== 'undefined') {
        ret.currency = result['幣別'];
        mapped['幣別'] = true;
      }
      for (let k in result) { if (Object.hasOwn(result, k) && !mapped[k] && ret[k] === undefined) ret[k] = result[k]; }
      return ret;
    }
  },
  'hydrator-Settlement-reference-false': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError) {
    // compiled hydrator for entity Settlement ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
    }
  },
  'hydrator-Settlement-reference-true': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError) {
    // compiled hydrator for entity Settlement ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
    }
  },
  'pkGetter-Settlement': function(isEntityOrRef) {
    // compiled pk getter for entity Settlement
    return function(entity) {
      return entity.id;
    }
  },
  'pkGetterConverted-Settlement': function(isEntityOrRef) {
    // compiled pk getter (with converted custom types) for entity Settlement
    return function(entity) {
      return entity.id;
    }
  },
  'pkSerializer-Settlement': function(isEntityOrRef, getCompositeKeyValue, getPrimaryKeyHash) {
    // compiled pk serializer for entity Settlement
    return function(entity) {
      return '' + entity.id;
    }
  },
  'hydrator-Setting-full-false': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError, convertToJSValue_types, convertToDatabaseValue_types, convertToJSValue_methods, convertToDatabaseValue_methods, convertToJSValue_home, convertToDatabaseValue_home, convertToJSValue_there, convertToDatabaseValue_there, convertToJSValue_ownRates, convertToDatabaseValue_ownRates, convertToJSValue_googleRate, convertToDatabaseValue_googleRate) {
    // compiled hydrator for entity Setting ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
      if (data.types === null) {
        entity.types = null;
      } else if (typeof data.types !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_types(data.types);
          data.types = convertToDatabaseValue_types(value);
          entity.types = value;
        } else {
          entity.types = data.types;
        }
      }
      if (data.methods === null) {
        entity.methods = null;
      } else if (typeof data.methods !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_methods(data.methods);
          data.methods = convertToDatabaseValue_methods(value);
          entity.methods = value;
        } else {
          entity.methods = data.methods;
        }
      }
      if (data.home === null) {
        entity.home = null;
      } else if (typeof data.home !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_home(data.home);
          data.home = convertToDatabaseValue_home(value);
          entity.home = value;
        } else {
          entity.home = data.home;
        }
      }
      if (data.there === null) {
        entity.there = null;
      } else if (typeof data.there !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_there(data.there);
          data.there = convertToDatabaseValue_there(value);
          entity.there = value;
        } else {
          entity.there = data.there;
        }
      }
      if (data.rateFrom === null) {
        entity.rateFrom = null;
      } else if (typeof data.rateFrom !== 'undefined') {
        entity.rateFrom = data.rateFrom;
      }
      if (data.ownRates === null) {
        entity.ownRates = null;
      } else if (typeof data.ownRates !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_ownRates(data.ownRates);
          data.ownRates = convertToDatabaseValue_ownRates(value);
          entity.ownRates = value;
        } else {
          entity.ownRates = data.ownRates;
        }
      }
      if (data.googleRate === null) {
        entity.googleRate = null;
      } else if (typeof data.googleRate !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_googleRate(data.googleRate);
          data.googleRate = convertToDatabaseValue_googleRate(value);
          entity.googleRate = value;
        } else {
          entity.googleRate = data.googleRate;
        }
      }
      if (data.hasOwnDebts === null) {
        entity.hasOwnDebts = null;
      } else if (typeof data.hasOwnDebts !== 'undefined') {
        entity.hasOwnDebts = !!data.hasOwnDebts;
      }
    }
  },
  'hydrator-Setting-full-true': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError, convertToJSValue_types, convertToDatabaseValue_types, convertToJSValue_methods, convertToDatabaseValue_methods, convertToJSValue_home, convertToDatabaseValue_home, convertToJSValue_there, convertToDatabaseValue_there, convertToJSValue_ownRates, convertToDatabaseValue_ownRates, convertToJSValue_googleRate, convertToDatabaseValue_googleRate) {
    // compiled hydrator for entity Setting ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
      if (data.types === null) {
        entity.types = null;
      } else if (typeof data.types !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_types(data.types);
          data.types = convertToDatabaseValue_types(value);
          entity.types = value;
        } else {
          entity.types = data.types;
        }
      }
      if (data.methods === null) {
        entity.methods = null;
      } else if (typeof data.methods !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_methods(data.methods);
          data.methods = convertToDatabaseValue_methods(value);
          entity.methods = value;
        } else {
          entity.methods = data.methods;
        }
      }
      if (data.home === null) {
        entity.home = null;
      } else if (typeof data.home !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_home(data.home);
          data.home = convertToDatabaseValue_home(value);
          entity.home = value;
        } else {
          entity.home = data.home;
        }
      }
      if (data.there === null) {
        entity.there = null;
      } else if (typeof data.there !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_there(data.there);
          data.there = convertToDatabaseValue_there(value);
          entity.there = value;
        } else {
          entity.there = data.there;
        }
      }
      if (data.rateFrom === null) {
        entity.rateFrom = null;
      } else if (typeof data.rateFrom !== 'undefined') {
        entity.rateFrom = data.rateFrom;
      }
      if (data.ownRates === null) {
        entity.ownRates = null;
      } else if (typeof data.ownRates !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_ownRates(data.ownRates);
          data.ownRates = convertToDatabaseValue_ownRates(value);
          entity.ownRates = value;
        } else {
          entity.ownRates = data.ownRates;
        }
      }
      if (data.googleRate === null) {
        entity.googleRate = null;
      } else if (typeof data.googleRate !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_googleRate(data.googleRate);
          data.googleRate = convertToDatabaseValue_googleRate(value);
          entity.googleRate = value;
        } else {
          entity.googleRate = data.googleRate;
        }
      }
      if (data.hasOwnDebts === null) {
        entity.hasOwnDebts = null;
      } else if (typeof data.hasOwnDebts !== 'undefined') {
        entity.hasOwnDebts = !!data.hasOwnDebts;
      }
    }
  },
  'comparator-Setting': function(compareArrays, compareBooleans, compareBuffers, compareObjects, equals) {
    // compiled comparator for entity Setting
    return function(last, current, options) {
      const diff = {};
      if (current.id === null && last.id === undefined) {
        diff.id = current.id;
      } else if (current.id == null && last.id == null) {
    
      } else if ((current.id != null && last.id == null) || (current.id == null && last.id != null)) {
        diff.id = current.id;
      } else if (!equals(last.id, current.id)) {
        diff.id = current.id;
      }
    
      if (current.types === null && last.types === undefined) {
        diff.types = current.types;
      } else if (current.types == null && last.types == null) {
    
      } else if ((current.types != null && last.types == null) || (current.types == null && last.types != null)) {
        diff.types = current.types;
      } else if (!equals(last.types, current.types)) {
        diff.types = current.types;
      }
    
      if (current.methods === null && last.methods === undefined) {
        diff.methods = current.methods;
      } else if (current.methods == null && last.methods == null) {
    
      } else if ((current.methods != null && last.methods == null) || (current.methods == null && last.methods != null)) {
        diff.methods = current.methods;
      } else if (!equals(last.methods, current.methods)) {
        diff.methods = current.methods;
      }
    
      if (current.home === null && last.home === undefined) {
        diff.home = current.home;
      } else if (current.home == null && last.home == null) {
    
      } else if ((current.home != null && last.home == null) || (current.home == null && last.home != null)) {
        diff.home = current.home;
      } else if (!equals(last.home, current.home)) {
        diff.home = current.home;
      }
    
      if (current.there === null && last.there === undefined) {
        diff.there = current.there;
      } else if (current.there == null && last.there == null) {
    
      } else if ((current.there != null && last.there == null) || (current.there == null && last.there != null)) {
        diff.there = current.there;
      } else if (!equals(last.there, current.there)) {
        diff.there = current.there;
      }
    
      if (current.rateFrom === null && last.rateFrom === undefined) {
        diff.rateFrom = current.rateFrom;
      } else if (current.rateFrom == null && last.rateFrom == null) {
    
      } else if ((current.rateFrom != null && last.rateFrom == null) || (current.rateFrom == null && last.rateFrom != null)) {
        diff.rateFrom = current.rateFrom;
      } else if (last.rateFrom !== current.rateFrom) {
        diff.rateFrom = current.rateFrom;
      }
    
      if (current.ownRates === null && last.ownRates === undefined) {
        diff.ownRates = current.ownRates;
      } else if (current.ownRates == null && last.ownRates == null) {
    
      } else if ((current.ownRates != null && last.ownRates == null) || (current.ownRates == null && last.ownRates != null)) {
        diff.ownRates = current.ownRates;
      } else if (!equals(last.ownRates, current.ownRates)) {
        diff.ownRates = current.ownRates;
      }
    
      if (current.googleRate === null && last.googleRate === undefined) {
        diff.googleRate = current.googleRate;
      } else if (current.googleRate == null && last.googleRate == null) {
    
      } else if ((current.googleRate != null && last.googleRate == null) || (current.googleRate == null && last.googleRate != null)) {
        diff.googleRate = current.googleRate;
      } else if (last.googleRate !== current.googleRate) {
        diff.googleRate = current.googleRate;
      }
    
      if (current.hasOwnDebts === null && last.hasOwnDebts === undefined) {
        diff.hasOwnDebts = current.hasOwnDebts;
      } else if (current.hasOwnDebts == null && last.hasOwnDebts == null) {
    
      } else if ((current.hasOwnDebts != null && last.hasOwnDebts == null) || (current.hasOwnDebts == null && last.hasOwnDebts != null)) {
        diff.hasOwnDebts = current.hasOwnDebts;
      } else if (!compareBooleans(last.hasOwnDebts, current.hasOwnDebts)) {
        diff.hasOwnDebts = current.hasOwnDebts;
      }
    
    if (options?.includeInverseSides) {
    }
      return diff;
    }
  },
  'snapshotGenerator-Setting': function(clone, cloneEmbeddable, convertToDatabaseValue_types, convertToDatabaseValue_methods, convertToDatabaseValue_home, convertToDatabaseValue_there, convertToDatabaseValue_ownRates, convertToDatabaseValue_googleRate) {
    return function(entity) {
      const ret = {};
      if (typeof entity.id !== 'undefined') {
        ret.id = clone(entity.id);
      }
    
      if (typeof entity.types !== 'undefined') {
        ret.types = clone(convertToDatabaseValue_types(entity.types));
      }
    
      if (typeof entity.methods !== 'undefined') {
        ret.methods = clone(convertToDatabaseValue_methods(entity.methods));
      }
    
      if (typeof entity.home !== 'undefined') {
        ret.home = clone(convertToDatabaseValue_home(entity.home));
      }
    
      if (typeof entity.there !== 'undefined') {
        ret.there = clone(convertToDatabaseValue_there(entity.there));
      }
    
      if (typeof entity.rateFrom !== 'undefined') {
        ret.rateFrom = entity.rateFrom;
      }
    
      if (typeof entity.ownRates !== 'undefined') {
        ret.ownRates = clone(convertToDatabaseValue_ownRates(entity.ownRates));
      }
    
      if (typeof entity.googleRate !== 'undefined') {
        ret.googleRate = convertToDatabaseValue_googleRate(entity.googleRate);
      }
    
      if (typeof entity.hasOwnDebts !== 'undefined') {
        ret.hasOwnDebts = entity.hasOwnDebts;
      }
    
      return ret;
    }
  },
  'resultMapper-Setting': function(PolymorphicRef) {
    // compiled mapper for entity Setting
    return function(result) {
      const ret = {};
      const mapped = {};
      if (typeof result.id !== 'undefined') {
        ret.id = result.id;
        mapped.id = true;
      }
      if (typeof result.types !== 'undefined') {
        ret.types = result.types;
        mapped.types = true;
      }
      if (typeof result.methods !== 'undefined') {
        ret.methods = result.methods;
        mapped.methods = true;
      }
      if (typeof result.home !== 'undefined') {
        ret.home = result.home;
        mapped.home = true;
      }
      if (typeof result.there !== 'undefined') {
        ret.there = result.there;
        mapped.there = true;
      }
      if (typeof result.rate_from !== 'undefined') {
        ret.rateFrom = result.rate_from;
        mapped.rate_from = true;
      }
      if (typeof result.own_rates !== 'undefined') {
        ret.ownRates = result.own_rates;
        mapped.own_rates = true;
      }
      if (typeof result.google_rate !== 'undefined') {
        ret.googleRate = result.google_rate;
        mapped.google_rate = true;
      }
      if (typeof result.has_own_debts !== 'undefined') {
        ret.hasOwnDebts = result.has_own_debts == null ? result.has_own_debts : !!result.has_own_debts;
        mapped.has_own_debts = true;
      }
      for (let k in result) { if (Object.hasOwn(result, k) && !mapped[k] && ret[k] === undefined) ret[k] = result[k]; }
      return ret;
    }
  },
  'hydrator-Setting-reference-false': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError) {
    // compiled hydrator for entity Setting ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
    }
  },
  'hydrator-Setting-reference-true': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError) {
    // compiled hydrator for entity Setting ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
    }
  },
  'pkGetter-Setting': function(isEntityOrRef) {
    // compiled pk getter for entity Setting
    return function(entity) {
      return entity.id;
    }
  },
  'pkGetterConverted-Setting': function(isEntityOrRef) {
    // compiled pk getter (with converted custom types) for entity Setting
    return function(entity) {
      return entity.id;
    }
  },
  'pkSerializer-Setting': function(isEntityOrRef, getCompositeKeyValue, getPrimaryKeyHash) {
    // compiled pk serializer for entity Setting
    return function(entity) {
      return '' + entity.id;
    }
  },
  'hydrator-Ride-full-false': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError, convertToJSValue_min, convertToDatabaseValue_min) {
    // compiled hydrator for entity Ride ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
      if (data.date === null) {
        entity.date = null;
      } else if (typeof data.date !== 'undefined') {
        entity.date = data.date;
      }
      if (data.from === null) {
        entity.from = null;
      } else if (typeof data.from !== 'undefined') {
        entity.from = data.from;
      }
      if (data.to === null) {
        entity.to = null;
      } else if (typeof data.to !== 'undefined') {
        entity.to = data.to;
      }
      if (data.line === null) {
        entity.line = null;
      } else if (typeof data.line !== 'undefined') {
        entity.line = data.line;
      }
      if (data.type === null) {
        entity.type = null;
      } else if (typeof data.type !== 'undefined') {
        entity.type = data.type;
      }
      if (data.min === null) {
        entity.min = null;
      } else if (typeof data.min !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_min(data.min);
          data.min = convertToDatabaseValue_min(value);
          entity.min = value;
        } else {
          entity.min = data.min;
        }
      }
      if (data.times === null) {
        entity.times = null;
      } else if (typeof data.times !== 'undefined') {
        entity.times = data.times;
      }
    }
  },
  'hydrator-Ride-full-true': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError, convertToJSValue_min, convertToDatabaseValue_min) {
    // compiled hydrator for entity Ride ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
      if (data.date === null) {
        entity.date = null;
      } else if (typeof data.date !== 'undefined') {
        entity.date = data.date;
      }
      if (data.from === null) {
        entity.from = null;
      } else if (typeof data.from !== 'undefined') {
        entity.from = data.from;
      }
      if (data.to === null) {
        entity.to = null;
      } else if (typeof data.to !== 'undefined') {
        entity.to = data.to;
      }
      if (data.line === null) {
        entity.line = null;
      } else if (typeof data.line !== 'undefined') {
        entity.line = data.line;
      }
      if (data.type === null) {
        entity.type = null;
      } else if (typeof data.type !== 'undefined') {
        entity.type = data.type;
      }
      if (data.min === null) {
        entity.min = null;
      } else if (typeof data.min !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_min(data.min);
          data.min = convertToDatabaseValue_min(value);
          entity.min = value;
        } else {
          entity.min = data.min;
        }
      }
      if (data.times === null) {
        entity.times = null;
      } else if (typeof data.times !== 'undefined') {
        entity.times = data.times;
      }
    }
  },
  'comparator-Ride': function(compareArrays, compareBooleans, compareBuffers, compareObjects, equals) {
    // compiled comparator for entity Ride
    return function(last, current, options) {
      const diff = {};
      if (current.id === null && last.id === undefined) {
        diff.id = current.id;
      } else if (current.id == null && last.id == null) {
    
      } else if ((current.id != null && last.id == null) || (current.id == null && last.id != null)) {
        diff.id = current.id;
      } else if (!equals(last.id, current.id)) {
        diff.id = current.id;
      }
    
      if (current.date === null && last.date === undefined) {
        diff.date = current.date;
      } else if (current.date == null && last.date == null) {
    
      } else if ((current.date != null && last.date == null) || (current.date == null && last.date != null)) {
        diff.date = current.date;
      } else if (last.date !== current.date) {
        diff.date = current.date;
      }
    
      if (current.from === null && last.from === undefined) {
        diff.from = current.from;
      } else if (current.from == null && last.from == null) {
    
      } else if ((current.from != null && last.from == null) || (current.from == null && last.from != null)) {
        diff.from = current.from;
      } else if (last.from !== current.from) {
        diff.from = current.from;
      }
    
      if (current.to === null && last.to === undefined) {
        diff.to = current.to;
      } else if (current.to == null && last.to == null) {
    
      } else if ((current.to != null && last.to == null) || (current.to == null && last.to != null)) {
        diff.to = current.to;
      } else if (last.to !== current.to) {
        diff.to = current.to;
      }
    
      if (current.line === null && last.line === undefined) {
        diff.line = current.line;
      } else if (current.line == null && last.line == null) {
    
      } else if ((current.line != null && last.line == null) || (current.line == null && last.line != null)) {
        diff.line = current.line;
      } else if (last.line !== current.line) {
        diff.line = current.line;
      }
    
      if (current.type === null && last.type === undefined) {
        diff.type = current.type;
      } else if (current.type == null && last.type == null) {
    
      } else if ((current.type != null && last.type == null) || (current.type == null && last.type != null)) {
        diff.type = current.type;
      } else if (last.type !== current.type) {
        diff.type = current.type;
      }
    
      if (current.min === null && last.min === undefined) {
        diff.min = current.min;
      } else if (current.min == null && last.min == null) {
    
      } else if ((current.min != null && last.min == null) || (current.min == null && last.min != null)) {
        diff.min = current.min;
      } else if (last.min !== current.min) {
        diff.min = current.min;
      }
    
      if (current.times === null && last.times === undefined) {
        diff.times = current.times;
      } else if (current.times == null && last.times == null) {
    
      } else if ((current.times != null && last.times == null) || (current.times == null && last.times != null)) {
        diff.times = current.times;
      } else if (last.times !== current.times) {
        diff.times = current.times;
      }
    
    if (options?.includeInverseSides) {
    }
      return diff;
    }
  },
  'snapshotGenerator-Ride': function(clone, cloneEmbeddable, convertToDatabaseValue_min) {
    return function(entity) {
      const ret = {};
      if (typeof entity.id !== 'undefined') {
        ret.id = clone(entity.id);
      }
    
      if (typeof entity.date !== 'undefined') {
        ret.date = entity.date;
      }
    
      if (typeof entity.from !== 'undefined') {
        ret.from = entity.from;
      }
    
      if (typeof entity.to !== 'undefined') {
        ret.to = entity.to;
      }
    
      if (typeof entity.line !== 'undefined') {
        ret.line = entity.line;
      }
    
      if (typeof entity.type !== 'undefined') {
        ret.type = entity.type;
      }
    
      if (typeof entity.min !== 'undefined') {
        ret.min = convertToDatabaseValue_min(entity.min);
      }
    
      if (typeof entity.times !== 'undefined') {
        ret.times = entity.times;
      }
    
      return ret;
    }
  },
  'resultMapper-Ride': function(PolymorphicRef) {
    // compiled mapper for entity Ride
    return function(result) {
      const ret = {};
      const mapped = {};
      if (typeof result.id !== 'undefined') {
        ret.id = result.id;
        mapped.id = true;
      }
      if (typeof result.date !== 'undefined') {
        ret.date = result.date;
        mapped.date = true;
      }
      if (typeof result.from !== 'undefined') {
        ret.from = result.from;
        mapped.from = true;
      }
      if (typeof result.to !== 'undefined') {
        ret.to = result.to;
        mapped.to = true;
      }
      if (typeof result.line !== 'undefined') {
        ret.line = result.line;
        mapped.line = true;
      }
      if (typeof result.type !== 'undefined') {
        ret.type = result.type;
        mapped.type = true;
      }
      if (typeof result.min !== 'undefined') {
        ret.min = result.min;
        mapped.min = true;
      }
      if (typeof result.times !== 'undefined') {
        ret.times = result.times;
        mapped.times = true;
      }
      for (let k in result) { if (Object.hasOwn(result, k) && !mapped[k] && ret[k] === undefined) ret[k] = result[k]; }
      return ret;
    }
  },
  'hydrator-Ride-reference-false': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError) {
    // compiled hydrator for entity Ride ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
    }
  },
  'hydrator-Ride-reference-true': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError) {
    // compiled hydrator for entity Ride ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
    }
  },
  'pkGetter-Ride': function(isEntityOrRef) {
    // compiled pk getter for entity Ride
    return function(entity) {
      return entity.id;
    }
  },
  'pkGetterConverted-Ride': function(isEntityOrRef) {
    // compiled pk getter (with converted custom types) for entity Ride
    return function(entity) {
      return entity.id;
    }
  },
  'pkSerializer-Ride': function(isEntityOrRef, getCompositeKeyValue, getPrimaryKeyHash) {
    // compiled pk serializer for entity Ride
    return function(entity) {
      return '' + entity.id;
    }
  },
  'hydrator-Repayment-full-false': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError, convertToJSValue_date, convertToDatabaseValue_date, ______87, ______88, ______89, ______90, convertToJSValue_amount, convertToDatabaseValue_amount, convertToJSValue_rate, convertToDatabaseValue_rate, ______96) {
    // compiled hydrator for entity Repayment ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
      if (data.place === null) {
        entity.place = null;
      } else if (typeof data.place !== 'undefined') {
        entity.place = data.place;
      }
      if (data.date === null) {
        entity.date = null;
      } else if (typeof data.date !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_date(data.date);
          entity.date = value;
        } else {
          entity.date = data.date;
        }
      }
      if (data.from === null) {
        entity.from = null;
      } else if (typeof data.from !== 'undefined') {
        if (isPrimaryKey(data.from, true)) {
          entity.from = factory.createReference(______87, data.from, { merge: true, convertCustomTypes, normalizeAccessors, schema });
        } else if (data.from && typeof data.from === 'object') {
          entity.from = factory.create(______88, data.from, { initialized: true, merge: true, newEntity, convertCustomTypes, normalizeAccessors, schema });
        }
      }
      if (data.to === null) {
        entity.to = null;
      } else if (typeof data.to !== 'undefined') {
        if (isPrimaryKey(data.to, true)) {
          entity.to = factory.createReference(______89, data.to, { merge: true, convertCustomTypes, normalizeAccessors, schema });
        } else if (data.to && typeof data.to === 'object') {
          entity.to = factory.create(______90, data.to, { initialized: true, merge: true, newEntity, convertCustomTypes, normalizeAccessors, schema });
        }
      }
      if (data.amount === null) {
        entity.amount = null;
      } else if (typeof data.amount !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_amount(data.amount);
          data.amount = convertToDatabaseValue_amount(value);
          entity.amount = value;
        } else {
          entity.amount = data.amount;
        }
      }
      if (data.currency === null) {
        entity.currency = null;
      } else if (typeof data.currency !== 'undefined') {
        entity.currency = data.currency;
      }
      if (data.rate === null) {
        entity.rate = null;
      } else if (typeof data.rate !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_rate(data.rate);
          data.rate = convertToDatabaseValue_rate(value);
          entity.rate = value;
        } else {
          entity.rate = data.rate;
        }
      }
      if (data.rateSource === null) {
        entity.rateSource = null;
      } else if (typeof data.rateSource !== 'undefined') {
        entity.rateSource = data.rateSource;
      }
      if (data.method === null) {
        entity.method = null;
      } else if (typeof data.method !== 'undefined') {
        entity.method = data.method;
      }
      const createCollectionItem_settlements = (value, entity) => {
        if (isPrimaryKey(value, false)) return factory.createReference(______96, value, { convertCustomTypes, schema, normalizeAccessors, merge: true });
        if (value && isEntity(value)) return value;
        return factory.create(______96, value, { newEntity, convertCustomTypes, schema, normalizeAccessors, merge: true });
      }
      if (data.settlements && !Array.isArray(data.settlements) && typeof data.settlements === 'object') {
        data.settlements = [data.settlements];
      }
      if (Array.isArray(data.settlements)) {
        const items = data.settlements.map(value => createCollectionItem_settlements(value, entity));
        if (newEntity) {
          Collection.create(entity, 'settlements', items, true).setDirty();
        } else {
          Collection.create(entity, 'settlements', undefined, false).hydrate(items, true, false, false, false, true);
        }
      } else if (!entity.settlements && data.settlements instanceof Collection) {
        entity.settlements = data.settlements;
      } else if (!entity.settlements) {
        const coll = Collection.create(entity, 'settlements', undefined, newEntity);
        coll.setDirty(false);
      }
    }
  },
  'hydrator-Repayment-full-true': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError, convertToJSValue_date, convertToDatabaseValue_date, ______100, ______101, ______102, ______103, convertToJSValue_amount, convertToDatabaseValue_amount, convertToJSValue_rate, convertToDatabaseValue_rate, ______109) {
    // compiled hydrator for entity Repayment ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
      if (data.place === null) {
        entity.place = null;
      } else if (typeof data.place !== 'undefined') {
        entity.place = data.place;
      }
      if (data.date === null) {
        entity.date = null;
      } else if (typeof data.date !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_date(data.date);
          entity.date = value;
        } else {
          entity.date = data.date;
        }
      }
      if (data.from === null) {
        entity.from = null;
      } else if (typeof data.from !== 'undefined') {
        if (isPrimaryKey(data.from, true)) {
          entity.from = factory.createReference(______100, data.from, { merge: true, convertCustomTypes, normalizeAccessors, schema });
        } else if (data.from && typeof data.from === 'object') {
          entity.from = factory.create(______101, data.from, { initialized: true, merge: true, newEntity, convertCustomTypes, normalizeAccessors, schema });
        }
      }
      if (data.to === null) {
        entity.to = null;
      } else if (typeof data.to !== 'undefined') {
        if (isPrimaryKey(data.to, true)) {
          entity.to = factory.createReference(______102, data.to, { merge: true, convertCustomTypes, normalizeAccessors, schema });
        } else if (data.to && typeof data.to === 'object') {
          entity.to = factory.create(______103, data.to, { initialized: true, merge: true, newEntity, convertCustomTypes, normalizeAccessors, schema });
        }
      }
      if (data.amount === null) {
        entity.amount = null;
      } else if (typeof data.amount !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_amount(data.amount);
          data.amount = convertToDatabaseValue_amount(value);
          entity.amount = value;
        } else {
          entity.amount = data.amount;
        }
      }
      if (data.currency === null) {
        entity.currency = null;
      } else if (typeof data.currency !== 'undefined') {
        entity.currency = data.currency;
      }
      if (data.rate === null) {
        entity.rate = null;
      } else if (typeof data.rate !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_rate(data.rate);
          data.rate = convertToDatabaseValue_rate(value);
          entity.rate = value;
        } else {
          entity.rate = data.rate;
        }
      }
      if (data.rateSource === null) {
        entity.rateSource = null;
      } else if (typeof data.rateSource !== 'undefined') {
        entity.rateSource = data.rateSource;
      }
      if (data.method === null) {
        entity.method = null;
      } else if (typeof data.method !== 'undefined') {
        entity.method = data.method;
      }
      const createCollectionItem_settlements = (value, entity) => {
        if (isPrimaryKey(value, false)) return factory.createReference(______109, value, { convertCustomTypes, schema, normalizeAccessors, merge: true });
        if (value && isEntity(value)) return value;
        return factory.create(______109, value, { newEntity, convertCustomTypes, schema, normalizeAccessors, merge: true });
      }
      if (data.settlements && !Array.isArray(data.settlements) && typeof data.settlements === 'object') {
        data.settlements = [data.settlements];
      }
      if (Array.isArray(data.settlements)) {
        const items = data.settlements.map(value => createCollectionItem_settlements(value, entity));
        if (newEntity) {
          Collection.create(entity, 'settlements', items, true).setDirty();
        } else {
          Collection.create(entity, 'settlements', undefined, false).hydrate(items, true, false, false, false, true);
        }
      } else if (!entity.settlements && data.settlements instanceof Collection) {
        entity.settlements = data.settlements;
      } else if (!entity.settlements) {
        const coll = Collection.create(entity, 'settlements', undefined, newEntity);
        coll.setDirty(false);
      }
    }
  },
  'comparator-Repayment': function(compareArrays, compareBooleans, compareBuffers, compareObjects, equals) {
    // compiled comparator for entity Repayment
    return function(last, current, options) {
      const diff = {};
      if (current.id === null && last.id === undefined) {
        diff.id = current.id;
      } else if (current.id == null && last.id == null) {
    
      } else if ((current.id != null && last.id == null) || (current.id == null && last.id != null)) {
        diff.id = current.id;
      } else if (!equals(last.id, current.id)) {
        diff.id = current.id;
      }
    
      if (current.place === null && last.place === undefined) {
        diff.place = current.place;
      } else if (current.place == null && last.place == null) {
    
      } else if ((current.place != null && last.place == null) || (current.place == null && last.place != null)) {
        diff.place = current.place;
      } else if (!equals(last.place, current.place)) {
        diff.place = current.place;
      }
    
      if (current.date === null && last.date === undefined) {
        diff.date = current.date;
      } else if (current.date == null && last.date == null) {
    
      } else if ((current.date != null && last.date == null) || (current.date == null && last.date != null)) {
        diff.date = current.date;
      } else if (last.date !== current.date) {
        diff.date = current.date;
      }
    
      if (current.from === null && last.from === undefined) {
        diff.from = current.from;
      } else if (current.from == null && last.from == null) {
    
      } else if ((current.from != null && last.from == null) || (current.from == null && last.from != null)) {
        diff.from = current.from;
      } else if (!equals(last.from, current.from)) {
        diff.from = current.from;
      }
    
      if (current.to === null && last.to === undefined) {
        diff.to = current.to;
      } else if (current.to == null && last.to == null) {
    
      } else if ((current.to != null && last.to == null) || (current.to == null && last.to != null)) {
        diff.to = current.to;
      } else if (!equals(last.to, current.to)) {
        diff.to = current.to;
      }
    
      if (current.amount === null && last.amount === undefined) {
        diff.amount = current.amount;
      } else if (current.amount == null && last.amount == null) {
    
      } else if ((current.amount != null && last.amount == null) || (current.amount == null && last.amount != null)) {
        diff.amount = current.amount;
      } else if (last.amount !== current.amount) {
        diff.amount = current.amount;
      }
    
      if (current.currency === null && last.currency === undefined) {
        diff.currency = current.currency;
      } else if (current.currency == null && last.currency == null) {
    
      } else if ((current.currency != null && last.currency == null) || (current.currency == null && last.currency != null)) {
        diff.currency = current.currency;
      } else if (last.currency !== current.currency) {
        diff.currency = current.currency;
      }
    
      if (current.rate === null && last.rate === undefined) {
        diff.rate = current.rate;
      } else if (current.rate == null && last.rate == null) {
    
      } else if ((current.rate != null && last.rate == null) || (current.rate == null && last.rate != null)) {
        diff.rate = current.rate;
      } else if (last.rate !== current.rate) {
        diff.rate = current.rate;
      }
    
      if (current.rateSource === null && last.rateSource === undefined) {
        diff.rateSource = current.rateSource;
      } else if (current.rateSource == null && last.rateSource == null) {
    
      } else if ((current.rateSource != null && last.rateSource == null) || (current.rateSource == null && last.rateSource != null)) {
        diff.rateSource = current.rateSource;
      } else if (last.rateSource !== current.rateSource) {
        diff.rateSource = current.rateSource;
      }
    
      if (current.method === null && last.method === undefined) {
        diff.method = current.method;
      } else if (current.method == null && last.method == null) {
    
      } else if ((current.method != null && last.method == null) || (current.method == null && last.method != null)) {
        diff.method = current.method;
      } else if (last.method !== current.method) {
        diff.method = current.method;
      }
    
    if (options?.includeInverseSides) {
    }
      return diff;
    }
  },
  'snapshotGenerator-Repayment': function(clone, cloneEmbeddable, convertToDatabaseValue_date, toArray, EntityIdentifier, convertToDatabaseValue_amount, convertToDatabaseValue_rate) {
    return function(entity) {
      const ret = {};
      if (typeof entity.id !== 'undefined') {
        ret.id = clone(entity.id);
      }
    
      if (typeof entity.place !== 'undefined') {
        ret.place = clone(entity.place);
      }
    
      if (typeof entity.date !== 'undefined') {
        ret.date = convertToDatabaseValue_date(entity.date);
      }
    
      if (typeof entity.from !== 'undefined') {
        if (entity.from === null) {
          ret.from = null;
        } else if (entity.from?.__helper.__identifier && !entity.from.__helper.hasPrimaryKey()) {
          ret.from = entity.from?.__helper.__identifier;
        } else if (typeof entity.from !== 'undefined') {
          ret.from = toArray(entity.from.__helper.getPrimaryKey(true));
        }
      }
    
      if (typeof entity.to !== 'undefined') {
        if (entity.to === null) {
          ret.to = null;
        } else if (entity.to?.__helper.__identifier && !entity.to.__helper.hasPrimaryKey()) {
          ret.to = entity.to?.__helper.__identifier;
        } else if (typeof entity.to !== 'undefined') {
          ret.to = toArray(entity.to.__helper.getPrimaryKey(true));
        }
      }
    
      if (typeof entity.amount !== 'undefined') {
        ret.amount = convertToDatabaseValue_amount(entity.amount);
      }
    
      if (typeof entity.currency !== 'undefined') {
        ret.currency = entity.currency;
      }
    
      if (typeof entity.rate !== 'undefined') {
        ret.rate = convertToDatabaseValue_rate(entity.rate);
      }
    
      if (typeof entity.rateSource !== 'undefined') {
        ret.rateSource = entity.rateSource;
      }
    
      if (typeof entity.method !== 'undefined') {
        ret.method = entity.method;
      }
    
      return ret;
    }
  },
  'resultMapper-Repayment': function(PolymorphicRef, convertDateToJSValue) {
    // compiled mapper for entity Repayment
    return function(result) {
      const ret = {};
      const mapped = {};
      if (typeof result['代號'] !== 'undefined') {
        ret.id = result['代號'];
        mapped['代號'] = true;
      }
      if (typeof result['列'] !== 'undefined') {
        ret.place = result['列'];
        mapped['列'] = true;
      }
      if (typeof result['日期'] !== 'undefined') {
        ret.date = result['日期'] instanceof Date ? convertDateToJSValue(result['日期']) : result['日期'];
        mapped['日期'] = true;
      }
      if (typeof result['誰給'] !== 'undefined') {
        ret.from = result['誰給'];
        mapped['誰給'] = true;
      }
      if (typeof result['給誰'] !== 'undefined') {
        ret.to = result['給誰'];
        mapped['給誰'] = true;
      }
      if (typeof result['金額'] !== 'undefined') {
        ret.amount = result['金額'];
        mapped['金額'] = true;
      }
      if (typeof result['幣別'] !== 'undefined') {
        ret.currency = result['幣別'];
        mapped['幣別'] = true;
      }
      if (typeof result['匯率'] !== 'undefined') {
        ret.rate = result['匯率'];
        mapped['匯率'] = true;
      }
      if (typeof result['匯率來源'] !== 'undefined') {
        ret.rateSource = result['匯率來源'];
        mapped['匯率來源'] = true;
      }
      if (typeof result['怎麼給'] !== 'undefined') {
        ret.method = result['怎麼給'];
        mapped['怎麼給'] = true;
      }
      for (let k in result) { if (Object.hasOwn(result, k) && !mapped[k] && ret[k] === undefined) ret[k] = result[k]; }
      return ret;
    }
  },
  'hydrator-Repayment-reference-false': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError) {
    // compiled hydrator for entity Repayment ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
    }
  },
  'hydrator-Repayment-reference-true': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError) {
    // compiled hydrator for entity Repayment ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
    }
  },
  'pkGetter-Repayment': function(isEntityOrRef) {
    // compiled pk getter for entity Repayment
    return function(entity) {
      return entity.id;
    }
  },
  'pkGetterConverted-Repayment': function(isEntityOrRef) {
    // compiled pk getter (with converted custom types) for entity Repayment
    return function(entity) {
      return entity.id;
    }
  },
  'pkSerializer-Repayment': function(isEntityOrRef, getCompositeKeyValue, getPrimaryKeyHash) {
    // compiled pk serializer for entity Repayment
    return function(entity) {
      return '' + entity.id;
    }
  },
  'hydrator-PlanDay-full-false': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError, convertToJSValue_steps, convertToDatabaseValue_steps) {
    // compiled hydrator for entity PlanDay ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
      if (data.date === null) {
        entity.date = null;
      } else if (typeof data.date !== 'undefined') {
        entity.date = data.date;
      }
      if (data.steps === null) {
        entity.steps = null;
      } else if (typeof data.steps !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_steps(data.steps);
          data.steps = convertToDatabaseValue_steps(value);
          entity.steps = value;
        } else {
          entity.steps = data.steps;
        }
      }
    }
  },
  'hydrator-PlanDay-full-true': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError, convertToJSValue_steps, convertToDatabaseValue_steps) {
    // compiled hydrator for entity PlanDay ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
      if (data.date === null) {
        entity.date = null;
      } else if (typeof data.date !== 'undefined') {
        entity.date = data.date;
      }
      if (data.steps === null) {
        entity.steps = null;
      } else if (typeof data.steps !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_steps(data.steps);
          data.steps = convertToDatabaseValue_steps(value);
          entity.steps = value;
        } else {
          entity.steps = data.steps;
        }
      }
    }
  },
  'comparator-PlanDay': function(compareArrays, compareBooleans, compareBuffers, compareObjects, equals) {
    // compiled comparator for entity PlanDay
    return function(last, current, options) {
      const diff = {};
      if (current.id === null && last.id === undefined) {
        diff.id = current.id;
      } else if (current.id == null && last.id == null) {
    
      } else if ((current.id != null && last.id == null) || (current.id == null && last.id != null)) {
        diff.id = current.id;
      } else if (!equals(last.id, current.id)) {
        diff.id = current.id;
      }
    
      if (current.date === null && last.date === undefined) {
        diff.date = current.date;
      } else if (current.date == null && last.date == null) {
    
      } else if ((current.date != null && last.date == null) || (current.date == null && last.date != null)) {
        diff.date = current.date;
      } else if (last.date !== current.date) {
        diff.date = current.date;
      }
    
      if (current.steps === null && last.steps === undefined) {
        diff.steps = current.steps;
      } else if (current.steps == null && last.steps == null) {
    
      } else if ((current.steps != null && last.steps == null) || (current.steps == null && last.steps != null)) {
        diff.steps = current.steps;
      } else if (!equals(last.steps, current.steps)) {
        diff.steps = current.steps;
      }
    
    if (options?.includeInverseSides) {
    }
      return diff;
    }
  },
  'snapshotGenerator-PlanDay': function(clone, cloneEmbeddable, convertToDatabaseValue_steps) {
    return function(entity) {
      const ret = {};
      if (typeof entity.id !== 'undefined') {
        ret.id = clone(entity.id);
      }
    
      if (typeof entity.date !== 'undefined') {
        ret.date = entity.date;
      }
    
      if (typeof entity.steps !== 'undefined') {
        ret.steps = clone(convertToDatabaseValue_steps(entity.steps));
      }
    
      return ret;
    }
  },
  'resultMapper-PlanDay': function(PolymorphicRef) {
    // compiled mapper for entity PlanDay
    return function(result) {
      const ret = {};
      const mapped = {};
      if (typeof result.id !== 'undefined') {
        ret.id = result.id;
        mapped.id = true;
      }
      if (typeof result.date !== 'undefined') {
        ret.date = result.date;
        mapped.date = true;
      }
      if (typeof result.steps !== 'undefined') {
        ret.steps = result.steps;
        mapped.steps = true;
      }
      for (let k in result) { if (Object.hasOwn(result, k) && !mapped[k] && ret[k] === undefined) ret[k] = result[k]; }
      return ret;
    }
  },
  'hydrator-PlanDay-reference-false': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError) {
    // compiled hydrator for entity PlanDay ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
    }
  },
  'hydrator-PlanDay-reference-true': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError) {
    // compiled hydrator for entity PlanDay ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
    }
  },
  'pkGetter-PlanDay': function(isEntityOrRef) {
    // compiled pk getter for entity PlanDay
    return function(entity) {
      return entity.id;
    }
  },
  'pkGetterConverted-PlanDay': function(isEntityOrRef) {
    // compiled pk getter (with converted custom types) for entity PlanDay
    return function(entity) {
      return entity.id;
    }
  },
  'pkSerializer-PlanDay': function(isEntityOrRef, getCompositeKeyValue, getPrimaryKeyHash) {
    // compiled pk serializer for entity PlanDay
    return function(entity) {
      return '' + entity.id;
    }
  },
  'hydrator-Payment-full-false': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError, ______122, ______123, prop_expense_124, syncSnapshot, ______125, ______126, convertToJSValue_date, convertToDatabaseValue_date, convertToJSValue_amount, convertToDatabaseValue_amount) {
    // compiled hydrator for entity Payment ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
      if (data.place === null) {
        entity.place = null;
      } else if (typeof data.place !== 'undefined') {
        entity.place = data.place;
      }
      if (data.expense === null) {
        entity.expense = null;
      } else if (typeof data.expense !== 'undefined') {
        if (isPrimaryKey(data.expense, true)) {
          entity.expense = factory.createReference(______122, data.expense, { merge: true, convertCustomTypes, normalizeAccessors, schema });
        } else if (data.expense && typeof data.expense === 'object') {
          entity.expense = factory.create(______123, data.expense, { initialized: true, merge: true, newEntity, convertCustomTypes, normalizeAccessors, schema });
        }
      }
      if (!newEntity && data.expense != null && entity.expense) {
        syncSnapshot(entity, prop_expense_124, Reference.unwrapReference(entity.expense));
      }
      if (data.member === null) {
        entity.member = null;
      } else if (typeof data.member !== 'undefined') {
        if (isPrimaryKey(data.member, true)) {
          entity.member = factory.createReference(______125, data.member, { merge: true, convertCustomTypes, normalizeAccessors, schema });
        } else if (data.member && typeof data.member === 'object') {
          entity.member = factory.create(______126, data.member, { initialized: true, merge: true, newEntity, convertCustomTypes, normalizeAccessors, schema });
        }
      }
      if (data.date === null) {
        entity.date = null;
      } else if (typeof data.date !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_date(data.date);
          entity.date = value;
        } else {
          entity.date = data.date;
        }
      }
      if (data.amount === null) {
        entity.amount = null;
      } else if (typeof data.amount !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_amount(data.amount);
          data.amount = convertToDatabaseValue_amount(value);
          entity.amount = value;
        } else {
          entity.amount = data.amount;
        }
      }
      if (data.currency === null) {
        entity.currency = null;
      } else if (typeof data.currency !== 'undefined') {
        entity.currency = data.currency;
      }
      if (data.pay === null) {
        entity.pay = null;
      } else if (typeof data.pay !== 'undefined') {
        entity.pay = data.pay;
      }
    }
  },
  'hydrator-Payment-full-true': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError, ______133, ______134, prop_expense_135, syncSnapshot, ______136, ______137, convertToJSValue_date, convertToDatabaseValue_date, convertToJSValue_amount, convertToDatabaseValue_amount) {
    // compiled hydrator for entity Payment ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
      if (data.place === null) {
        entity.place = null;
      } else if (typeof data.place !== 'undefined') {
        entity.place = data.place;
      }
      if (data.expense === null) {
        entity.expense = null;
      } else if (typeof data.expense !== 'undefined') {
        if (isPrimaryKey(data.expense, true)) {
          entity.expense = factory.createReference(______133, data.expense, { merge: true, convertCustomTypes, normalizeAccessors, schema });
        } else if (data.expense && typeof data.expense === 'object') {
          entity.expense = factory.create(______134, data.expense, { initialized: true, merge: true, newEntity, convertCustomTypes, normalizeAccessors, schema });
        }
      }
      if (!newEntity && data.expense != null && entity.expense) {
        syncSnapshot(entity, prop_expense_135, Reference.unwrapReference(entity.expense));
      }
      if (data.member === null) {
        entity.member = null;
      } else if (typeof data.member !== 'undefined') {
        if (isPrimaryKey(data.member, true)) {
          entity.member = factory.createReference(______136, data.member, { merge: true, convertCustomTypes, normalizeAccessors, schema });
        } else if (data.member && typeof data.member === 'object') {
          entity.member = factory.create(______137, data.member, { initialized: true, merge: true, newEntity, convertCustomTypes, normalizeAccessors, schema });
        }
      }
      if (data.date === null) {
        entity.date = null;
      } else if (typeof data.date !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_date(data.date);
          entity.date = value;
        } else {
          entity.date = data.date;
        }
      }
      if (data.amount === null) {
        entity.amount = null;
      } else if (typeof data.amount !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_amount(data.amount);
          data.amount = convertToDatabaseValue_amount(value);
          entity.amount = value;
        } else {
          entity.amount = data.amount;
        }
      }
      if (data.currency === null) {
        entity.currency = null;
      } else if (typeof data.currency !== 'undefined') {
        entity.currency = data.currency;
      }
      if (data.pay === null) {
        entity.pay = null;
      } else if (typeof data.pay !== 'undefined') {
        entity.pay = data.pay;
      }
    }
  },
  'comparator-Payment': function(compareArrays, compareBooleans, compareBuffers, compareObjects, equals) {
    // compiled comparator for entity Payment
    return function(last, current, options) {
      const diff = {};
      if (current.id === null && last.id === undefined) {
        diff.id = current.id;
      } else if (current.id == null && last.id == null) {
    
      } else if ((current.id != null && last.id == null) || (current.id == null && last.id != null)) {
        diff.id = current.id;
      } else if (!equals(last.id, current.id)) {
        diff.id = current.id;
      }
    
      if (current.place === null && last.place === undefined) {
        diff.place = current.place;
      } else if (current.place == null && last.place == null) {
    
      } else if ((current.place != null && last.place == null) || (current.place == null && last.place != null)) {
        diff.place = current.place;
      } else if (!equals(last.place, current.place)) {
        diff.place = current.place;
      }
    
      if (current.expense === null && last.expense === undefined) {
        diff.expense = current.expense;
      } else if (current.expense == null && last.expense == null) {
    
      } else if ((current.expense != null && last.expense == null) || (current.expense == null && last.expense != null)) {
        diff.expense = current.expense;
      } else if (!equals(last.expense, current.expense)) {
        diff.expense = current.expense;
      }
    
      if (current.member === null && last.member === undefined) {
        diff.member = current.member;
      } else if (current.member == null && last.member == null) {
    
      } else if ((current.member != null && last.member == null) || (current.member == null && last.member != null)) {
        diff.member = current.member;
      } else if (!equals(last.member, current.member)) {
        diff.member = current.member;
      }
    
      if (current.date === null && last.date === undefined) {
        diff.date = current.date;
      } else if (current.date == null && last.date == null) {
    
      } else if ((current.date != null && last.date == null) || (current.date == null && last.date != null)) {
        diff.date = current.date;
      } else if (last.date !== current.date) {
        diff.date = current.date;
      }
    
      if (current.amount === null && last.amount === undefined) {
        diff.amount = current.amount;
      } else if (current.amount == null && last.amount == null) {
    
      } else if ((current.amount != null && last.amount == null) || (current.amount == null && last.amount != null)) {
        diff.amount = current.amount;
      } else if (last.amount !== current.amount) {
        diff.amount = current.amount;
      }
    
      if (current.currency === null && last.currency === undefined) {
        diff.currency = current.currency;
      } else if (current.currency == null && last.currency == null) {
    
      } else if ((current.currency != null && last.currency == null) || (current.currency == null && last.currency != null)) {
        diff.currency = current.currency;
      } else if (last.currency !== current.currency) {
        diff.currency = current.currency;
      }
    
      if (current.pay === null && last.pay === undefined) {
        diff.pay = current.pay;
      } else if (current.pay == null && last.pay == null) {
    
      } else if ((current.pay != null && last.pay == null) || (current.pay == null && last.pay != null)) {
        diff.pay = current.pay;
      } else if (last.pay !== current.pay) {
        diff.pay = current.pay;
      }
    
    if (options?.includeInverseSides) {
    }
      return diff;
    }
  },
  'snapshotGenerator-Payment': function(clone, cloneEmbeddable, toArray, EntityIdentifier, convertToDatabaseValue_date, convertToDatabaseValue_amount) {
    return function(entity) {
      const ret = {};
      if (typeof entity.id !== 'undefined') {
        ret.id = clone(entity.id);
      }
    
      if (typeof entity.place !== 'undefined') {
        ret.place = clone(entity.place);
      }
    
      if (typeof entity.expense !== 'undefined') {
        if (entity.expense === null) {
          ret.expense = null;
        } else if (entity.expense?.__helper.__identifier && !entity.expense.__helper.hasPrimaryKey()) {
          ret.expense = entity.expense?.__helper.__identifier;
        } else if (typeof entity.expense !== 'undefined') {
          ret.expense = toArray(entity.expense.__helper.getPrimaryKey(true));
        }
      }
    
      if (typeof entity.member !== 'undefined') {
        if (entity.member === null) {
          ret.member = null;
        } else if (entity.member?.__helper.__identifier && !entity.member.__helper.hasPrimaryKey()) {
          ret.member = entity.member?.__helper.__identifier;
        } else if (typeof entity.member !== 'undefined') {
          ret.member = toArray(entity.member.__helper.getPrimaryKey(true));
        }
      }
    
      if (typeof entity.date !== 'undefined') {
        ret.date = convertToDatabaseValue_date(entity.date);
      }
    
      if (typeof entity.amount !== 'undefined') {
        ret.amount = convertToDatabaseValue_amount(entity.amount);
      }
    
      if (typeof entity.currency !== 'undefined') {
        ret.currency = entity.currency;
      }
    
      if (typeof entity.pay !== 'undefined') {
        ret.pay = entity.pay;
      }
    
      return ret;
    }
  },
  'resultMapper-Payment': function(PolymorphicRef, convertDateToJSValue) {
    // compiled mapper for entity Payment
    return function(result) {
      const ret = {};
      const mapped = {};
      if (typeof result['代號'] !== 'undefined') {
        ret.id = result['代號'];
        mapped['代號'] = true;
      }
      if (typeof result['列'] !== 'undefined') {
        ret.place = result['列'];
        mapped['列'] = true;
      }
      if (typeof result['消費'] !== 'undefined') {
        ret.expense = result['消費'];
        mapped['消費'] = true;
      }
      if (typeof result['誰付'] !== 'undefined') {
        ret.member = result['誰付'];
        mapped['誰付'] = true;
      }
      if (typeof result['日期'] !== 'undefined') {
        ret.date = result['日期'] instanceof Date ? convertDateToJSValue(result['日期']) : result['日期'];
        mapped['日期'] = true;
      }
      if (typeof result['金額'] !== 'undefined') {
        ret.amount = result['金額'];
        mapped['金額'] = true;
      }
      if (typeof result['幣別'] !== 'undefined') {
        ret.currency = result['幣別'];
        mapped['幣別'] = true;
      }
      if (typeof result['付款方式'] !== 'undefined') {
        ret.pay = result['付款方式'];
        mapped['付款方式'] = true;
      }
      for (let k in result) { if (Object.hasOwn(result, k) && !mapped[k] && ret[k] === undefined) ret[k] = result[k]; }
      return ret;
    }
  },
  'hydrator-Payment-reference-false': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError) {
    // compiled hydrator for entity Payment ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
    }
  },
  'hydrator-Payment-reference-true': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError) {
    // compiled hydrator for entity Payment ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
    }
  },
  'pkGetter-Payment': function(isEntityOrRef) {
    // compiled pk getter for entity Payment
    return function(entity) {
      return entity.id;
    }
  },
  'pkGetterConverted-Payment': function(isEntityOrRef) {
    // compiled pk getter (with converted custom types) for entity Payment
    return function(entity) {
      return entity.id;
    }
  },
  'pkSerializer-Payment': function(isEntityOrRef, getCompositeKeyValue, getPrimaryKeyHash) {
    // compiled pk serializer for entity Payment
    return function(entity) {
      return '' + entity.id;
    }
  },
  'hydrator-Member-full-false': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError) {
    // compiled hydrator for entity Member ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
      if (data.name === null) {
        entity.name = null;
      } else if (typeof data.name !== 'undefined') {
        entity.name = data.name;
      }
      if (data.tag === null) {
        entity.tag = null;
      } else if (typeof data.tag !== 'undefined') {
        entity.tag = data.tag;
      }
      if (data.formerNames === null) {
        entity.formerNames = null;
      } else if (typeof data.formerNames !== 'undefined') {
        entity.formerNames = data.formerNames;
      }
      if (data.place === null) {
        entity.place = null;
      } else if (typeof data.place !== 'undefined') {
        entity.place = data.place;
      }
    }
  },
  'hydrator-Member-full-true': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError) {
    // compiled hydrator for entity Member ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
      if (data.name === null) {
        entity.name = null;
      } else if (typeof data.name !== 'undefined') {
        entity.name = data.name;
      }
      if (data.tag === null) {
        entity.tag = null;
      } else if (typeof data.tag !== 'undefined') {
        entity.tag = data.tag;
      }
      if (data.formerNames === null) {
        entity.formerNames = null;
      } else if (typeof data.formerNames !== 'undefined') {
        entity.formerNames = data.formerNames;
      }
      if (data.place === null) {
        entity.place = null;
      } else if (typeof data.place !== 'undefined') {
        entity.place = data.place;
      }
    }
  },
  'comparator-Member': function(compareArrays, compareBooleans, compareBuffers, compareObjects, equals) {
    // compiled comparator for entity Member
    return function(last, current, options) {
      const diff = {};
      if (current.id === null && last.id === undefined) {
        diff.id = current.id;
      } else if (current.id == null && last.id == null) {
    
      } else if ((current.id != null && last.id == null) || (current.id == null && last.id != null)) {
        diff.id = current.id;
      } else if (!equals(last.id, current.id)) {
        diff.id = current.id;
      }
    
      if (current.name === null && last.name === undefined) {
        diff.name = current.name;
      } else if (current.name == null && last.name == null) {
    
      } else if ((current.name != null && last.name == null) || (current.name == null && last.name != null)) {
        diff.name = current.name;
      } else if (last.name !== current.name) {
        diff.name = current.name;
      }
    
      if (current.tag === null && last.tag === undefined) {
        diff.tag = current.tag;
      } else if (current.tag == null && last.tag == null) {
    
      } else if ((current.tag != null && last.tag == null) || (current.tag == null && last.tag != null)) {
        diff.tag = current.tag;
      } else if (last.tag !== current.tag) {
        diff.tag = current.tag;
      }
    
      if (current.formerNames === null && last.formerNames === undefined) {
        diff.formerNames = current.formerNames;
      } else if (current.formerNames == null && last.formerNames == null) {
    
      } else if ((current.formerNames != null && last.formerNames == null) || (current.formerNames == null && last.formerNames != null)) {
        diff.formerNames = current.formerNames;
      } else if (last.formerNames !== current.formerNames) {
        diff.formerNames = current.formerNames;
      }
    
      if (current.place === null && last.place === undefined) {
        diff.place = current.place;
      } else if (current.place == null && last.place == null) {
    
      } else if ((current.place != null && last.place == null) || (current.place == null && last.place != null)) {
        diff.place = current.place;
      } else if (!equals(last.place, current.place)) {
        diff.place = current.place;
      }
    
    if (options?.includeInverseSides) {
    }
      return diff;
    }
  },
  'snapshotGenerator-Member': function(clone, cloneEmbeddable) {
    return function(entity) {
      const ret = {};
      if (typeof entity.id !== 'undefined') {
        ret.id = clone(entity.id);
      }
    
      if (typeof entity.name !== 'undefined') {
        ret.name = entity.name;
      }
    
      if (typeof entity.tag !== 'undefined') {
        ret.tag = entity.tag;
      }
    
      if (typeof entity.formerNames !== 'undefined') {
        ret.formerNames = entity.formerNames;
      }
    
      if (typeof entity.place !== 'undefined') {
        ret.place = clone(entity.place);
      }
    
      return ret;
    }
  },
  'resultMapper-Member': function(PolymorphicRef) {
    // compiled mapper for entity Member
    return function(result) {
      const ret = {};
      const mapped = {};
      if (typeof result['代號'] !== 'undefined') {
        ret.id = result['代號'];
        mapped['代號'] = true;
      }
      if (typeof result['名字'] !== 'undefined') {
        ret.name = result['名字'];
        mapped['名字'] = true;
      }
      if (typeof result['識別碼'] !== 'undefined') {
        ret.tag = result['識別碼'];
        mapped['識別碼'] = true;
      }
      if (typeof result['用過的名字'] !== 'undefined') {
        ret.formerNames = result['用過的名字'];
        mapped['用過的名字'] = true;
      }
      if (typeof result['列'] !== 'undefined') {
        ret.place = result['列'];
        mapped['列'] = true;
      }
      for (let k in result) { if (Object.hasOwn(result, k) && !mapped[k] && ret[k] === undefined) ret[k] = result[k]; }
      return ret;
    }
  },
  'hydrator-Member-reference-false': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError) {
    // compiled hydrator for entity Member ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
    }
  },
  'hydrator-Member-reference-true': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError) {
    // compiled hydrator for entity Member ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
    }
  },
  'pkGetter-Member': function(isEntityOrRef) {
    // compiled pk getter for entity Member
    return function(entity) {
      return entity.id;
    }
  },
  'pkGetterConverted-Member': function(isEntityOrRef) {
    // compiled pk getter (with converted custom types) for entity Member
    return function(entity) {
      return entity.id;
    }
  },
  'pkSerializer-Member': function(isEntityOrRef, getCompositeKeyValue, getPrimaryKeyHash) {
    // compiled pk serializer for entity Member
    return function(entity) {
      return '' + entity.id;
    }
  },
  'hydrator-Expense-full-false': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError, convertToJSValue_date, convertToDatabaseValue_date, convertToJSValue_amount, convertToDatabaseValue_amount, convertToJSValue_rate, convertToDatabaseValue_rate, ______166, ______167, ______170, ______171, ______173, ______174) {
    // compiled hydrator for entity Expense ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
      if (data.place === null) {
        entity.place = null;
      } else if (typeof data.place !== 'undefined') {
        entity.place = data.place;
      }
      if (data.date === null) {
        entity.date = null;
      } else if (typeof data.date !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_date(data.date);
          entity.date = value;
        } else {
          entity.date = data.date;
        }
      }
      if (data.item === null) {
        entity.item = null;
      } else if (typeof data.item !== 'undefined') {
        entity.item = data.item;
      }
      if (data.type === null) {
        entity.type = null;
      } else if (typeof data.type !== 'undefined') {
        entity.type = data.type;
      }
      if (data.amount === null) {
        entity.amount = null;
      } else if (typeof data.amount !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_amount(data.amount);
          data.amount = convertToDatabaseValue_amount(value);
          entity.amount = value;
        } else {
          entity.amount = data.amount;
        }
      }
      if (data.currency === null) {
        entity.currency = null;
      } else if (typeof data.currency !== 'undefined') {
        entity.currency = data.currency;
      }
      if (data.pay === null) {
        entity.pay = null;
      } else if (typeof data.pay !== 'undefined') {
        entity.pay = data.pay;
      }
      if (data.rate === null) {
        entity.rate = null;
      } else if (typeof data.rate !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_rate(data.rate);
          data.rate = convertToDatabaseValue_rate(value);
          entity.rate = value;
        } else {
          entity.rate = data.rate;
        }
      }
      if (data.rateSource === null) {
        entity.rateSource = null;
      } else if (typeof data.rateSource !== 'undefined') {
        entity.rateSource = data.rateSource;
      }
      if (data.payer === null) {
        entity.payer = null;
      } else if (typeof data.payer !== 'undefined') {
        if (isPrimaryKey(data.payer, true)) {
          entity.payer = factory.createReference(______166, data.payer, { merge: true, convertCustomTypes, normalizeAccessors, schema });
        } else if (data.payer && typeof data.payer === 'object') {
          entity.payer = factory.create(______167, data.payer, { initialized: true, merge: true, newEntity, convertCustomTypes, normalizeAccessors, schema });
        }
      }
      if (data.settling === null) {
        entity.settling = null;
      } else if (typeof data.settling !== 'undefined') {
        entity.settling = data.settling;
      }
      if (data.flag === null) {
        entity.flag = null;
      } else if (typeof data.flag !== 'undefined') {
        entity.flag = !!data.flag;
      }
      if (data.askedBy === null) {
        entity.askedBy = null;
      } else if (typeof data.askedBy !== 'undefined') {
        if (isPrimaryKey(data.askedBy, true)) {
          entity.askedBy = factory.createReference(______170, data.askedBy, { merge: true, convertCustomTypes, normalizeAccessors, schema });
        } else if (data.askedBy && typeof data.askedBy === 'object') {
          entity.askedBy = factory.create(______171, data.askedBy, { initialized: true, merge: true, newEntity, convertCustomTypes, normalizeAccessors, schema });
        }
      }
      if (data.stop === null) {
        entity.stop = null;
      } else if (typeof data.stop !== 'undefined') {
        entity.stop = data.stop;
      }
      const createCollectionItem_shares = (value, entity) => {
        if (isPrimaryKey(value, false)) return factory.createReference(______173, value, { convertCustomTypes, schema, normalizeAccessors, merge: true });
        if (value && isEntity(value)) return value;
        return factory.create(______173, value, { newEntity, convertCustomTypes, schema, normalizeAccessors, merge: true });
      }
      if (data.shares && !Array.isArray(data.shares) && typeof data.shares === 'object') {
        data.shares = [data.shares];
      }
      if (Array.isArray(data.shares)) {
        const items = data.shares.map(value => createCollectionItem_shares(value, entity));
        if (newEntity) {
          Collection.create(entity, 'shares', items, true).setDirty();
        } else {
          Collection.create(entity, 'shares', undefined, false).hydrate(items, true, false, false, false, true);
        }
      } else if (!entity.shares && data.shares instanceof Collection) {
        entity.shares = data.shares;
      } else if (!entity.shares) {
        const coll = Collection.create(entity, 'shares', undefined, newEntity);
        coll.setDirty(false);
      }
      const createCollectionItem_payments = (value, entity) => {
        if (isPrimaryKey(value, false)) return factory.createReference(______174, value, { convertCustomTypes, schema, normalizeAccessors, merge: true });
        if (value && isEntity(value)) return value;
        return factory.create(______174, value, { newEntity, convertCustomTypes, schema, normalizeAccessors, merge: true });
      }
      if (data.payments && !Array.isArray(data.payments) && typeof data.payments === 'object') {
        data.payments = [data.payments];
      }
      if (Array.isArray(data.payments)) {
        const items = data.payments.map(value => createCollectionItem_payments(value, entity));
        if (newEntity) {
          Collection.create(entity, 'payments', items, true).setDirty();
        } else {
          Collection.create(entity, 'payments', undefined, false).hydrate(items, true, false, false, false, true);
        }
      } else if (!entity.payments && data.payments instanceof Collection) {
        entity.payments = data.payments;
      } else if (!entity.payments) {
        const coll = Collection.create(entity, 'payments', undefined, newEntity);
        coll.setDirty(false);
      }
    }
  },
  'hydrator-Expense-full-true': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError, convertToJSValue_date, convertToDatabaseValue_date, convertToJSValue_amount, convertToDatabaseValue_amount, convertToJSValue_rate, convertToDatabaseValue_rate, ______185, ______186, ______189, ______190, ______192, ______193) {
    // compiled hydrator for entity Expense ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
      if (data.place === null) {
        entity.place = null;
      } else if (typeof data.place !== 'undefined') {
        entity.place = data.place;
      }
      if (data.date === null) {
        entity.date = null;
      } else if (typeof data.date !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_date(data.date);
          entity.date = value;
        } else {
          entity.date = data.date;
        }
      }
      if (data.item === null) {
        entity.item = null;
      } else if (typeof data.item !== 'undefined') {
        entity.item = data.item;
      }
      if (data.type === null) {
        entity.type = null;
      } else if (typeof data.type !== 'undefined') {
        entity.type = data.type;
      }
      if (data.amount === null) {
        entity.amount = null;
      } else if (typeof data.amount !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_amount(data.amount);
          data.amount = convertToDatabaseValue_amount(value);
          entity.amount = value;
        } else {
          entity.amount = data.amount;
        }
      }
      if (data.currency === null) {
        entity.currency = null;
      } else if (typeof data.currency !== 'undefined') {
        entity.currency = data.currency;
      }
      if (data.pay === null) {
        entity.pay = null;
      } else if (typeof data.pay !== 'undefined') {
        entity.pay = data.pay;
      }
      if (data.rate === null) {
        entity.rate = null;
      } else if (typeof data.rate !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_rate(data.rate);
          data.rate = convertToDatabaseValue_rate(value);
          entity.rate = value;
        } else {
          entity.rate = data.rate;
        }
      }
      if (data.rateSource === null) {
        entity.rateSource = null;
      } else if (typeof data.rateSource !== 'undefined') {
        entity.rateSource = data.rateSource;
      }
      if (data.payer === null) {
        entity.payer = null;
      } else if (typeof data.payer !== 'undefined') {
        if (isPrimaryKey(data.payer, true)) {
          entity.payer = factory.createReference(______185, data.payer, { merge: true, convertCustomTypes, normalizeAccessors, schema });
        } else if (data.payer && typeof data.payer === 'object') {
          entity.payer = factory.create(______186, data.payer, { initialized: true, merge: true, newEntity, convertCustomTypes, normalizeAccessors, schema });
        }
      }
      if (data.settling === null) {
        entity.settling = null;
      } else if (typeof data.settling !== 'undefined') {
        entity.settling = data.settling;
      }
      if (data.flag === null) {
        entity.flag = null;
      } else if (typeof data.flag !== 'undefined') {
        entity.flag = !!data.flag;
      }
      if (data.askedBy === null) {
        entity.askedBy = null;
      } else if (typeof data.askedBy !== 'undefined') {
        if (isPrimaryKey(data.askedBy, true)) {
          entity.askedBy = factory.createReference(______189, data.askedBy, { merge: true, convertCustomTypes, normalizeAccessors, schema });
        } else if (data.askedBy && typeof data.askedBy === 'object') {
          entity.askedBy = factory.create(______190, data.askedBy, { initialized: true, merge: true, newEntity, convertCustomTypes, normalizeAccessors, schema });
        }
      }
      if (data.stop === null) {
        entity.stop = null;
      } else if (typeof data.stop !== 'undefined') {
        entity.stop = data.stop;
      }
      const createCollectionItem_shares = (value, entity) => {
        if (isPrimaryKey(value, false)) return factory.createReference(______192, value, { convertCustomTypes, schema, normalizeAccessors, merge: true });
        if (value && isEntity(value)) return value;
        return factory.create(______192, value, { newEntity, convertCustomTypes, schema, normalizeAccessors, merge: true });
      }
      if (data.shares && !Array.isArray(data.shares) && typeof data.shares === 'object') {
        data.shares = [data.shares];
      }
      if (Array.isArray(data.shares)) {
        const items = data.shares.map(value => createCollectionItem_shares(value, entity));
        if (newEntity) {
          Collection.create(entity, 'shares', items, true).setDirty();
        } else {
          Collection.create(entity, 'shares', undefined, false).hydrate(items, true, false, false, false, true);
        }
      } else if (!entity.shares && data.shares instanceof Collection) {
        entity.shares = data.shares;
      } else if (!entity.shares) {
        const coll = Collection.create(entity, 'shares', undefined, newEntity);
        coll.setDirty(false);
      }
      const createCollectionItem_payments = (value, entity) => {
        if (isPrimaryKey(value, false)) return factory.createReference(______193, value, { convertCustomTypes, schema, normalizeAccessors, merge: true });
        if (value && isEntity(value)) return value;
        return factory.create(______193, value, { newEntity, convertCustomTypes, schema, normalizeAccessors, merge: true });
      }
      if (data.payments && !Array.isArray(data.payments) && typeof data.payments === 'object') {
        data.payments = [data.payments];
      }
      if (Array.isArray(data.payments)) {
        const items = data.payments.map(value => createCollectionItem_payments(value, entity));
        if (newEntity) {
          Collection.create(entity, 'payments', items, true).setDirty();
        } else {
          Collection.create(entity, 'payments', undefined, false).hydrate(items, true, false, false, false, true);
        }
      } else if (!entity.payments && data.payments instanceof Collection) {
        entity.payments = data.payments;
      } else if (!entity.payments) {
        const coll = Collection.create(entity, 'payments', undefined, newEntity);
        coll.setDirty(false);
      }
    }
  },
  'comparator-Expense': function(compareArrays, compareBooleans, compareBuffers, compareObjects, equals) {
    // compiled comparator for entity Expense
    return function(last, current, options) {
      const diff = {};
      if (current.id === null && last.id === undefined) {
        diff.id = current.id;
      } else if (current.id == null && last.id == null) {
    
      } else if ((current.id != null && last.id == null) || (current.id == null && last.id != null)) {
        diff.id = current.id;
      } else if (!equals(last.id, current.id)) {
        diff.id = current.id;
      }
    
      if (current.place === null && last.place === undefined) {
        diff.place = current.place;
      } else if (current.place == null && last.place == null) {
    
      } else if ((current.place != null && last.place == null) || (current.place == null && last.place != null)) {
        diff.place = current.place;
      } else if (!equals(last.place, current.place)) {
        diff.place = current.place;
      }
    
      if (current.date === null && last.date === undefined) {
        diff.date = current.date;
      } else if (current.date == null && last.date == null) {
    
      } else if ((current.date != null && last.date == null) || (current.date == null && last.date != null)) {
        diff.date = current.date;
      } else if (last.date !== current.date) {
        diff.date = current.date;
      }
    
      if (current.item === null && last.item === undefined) {
        diff.item = current.item;
      } else if (current.item == null && last.item == null) {
    
      } else if ((current.item != null && last.item == null) || (current.item == null && last.item != null)) {
        diff.item = current.item;
      } else if (last.item !== current.item) {
        diff.item = current.item;
      }
    
      if (current.type === null && last.type === undefined) {
        diff.type = current.type;
      } else if (current.type == null && last.type == null) {
    
      } else if ((current.type != null && last.type == null) || (current.type == null && last.type != null)) {
        diff.type = current.type;
      } else if (last.type !== current.type) {
        diff.type = current.type;
      }
    
      if (current.amount === null && last.amount === undefined) {
        diff.amount = current.amount;
      } else if (current.amount == null && last.amount == null) {
    
      } else if ((current.amount != null && last.amount == null) || (current.amount == null && last.amount != null)) {
        diff.amount = current.amount;
      } else if (last.amount !== current.amount) {
        diff.amount = current.amount;
      }
    
      if (current.currency === null && last.currency === undefined) {
        diff.currency = current.currency;
      } else if (current.currency == null && last.currency == null) {
    
      } else if ((current.currency != null && last.currency == null) || (current.currency == null && last.currency != null)) {
        diff.currency = current.currency;
      } else if (last.currency !== current.currency) {
        diff.currency = current.currency;
      }
    
      if (current.pay === null && last.pay === undefined) {
        diff.pay = current.pay;
      } else if (current.pay == null && last.pay == null) {
    
      } else if ((current.pay != null && last.pay == null) || (current.pay == null && last.pay != null)) {
        diff.pay = current.pay;
      } else if (last.pay !== current.pay) {
        diff.pay = current.pay;
      }
    
      if (current.rate === null && last.rate === undefined) {
        diff.rate = current.rate;
      } else if (current.rate == null && last.rate == null) {
    
      } else if ((current.rate != null && last.rate == null) || (current.rate == null && last.rate != null)) {
        diff.rate = current.rate;
      } else if (last.rate !== current.rate) {
        diff.rate = current.rate;
      }
    
      if (current.rateSource === null && last.rateSource === undefined) {
        diff.rateSource = current.rateSource;
      } else if (current.rateSource == null && last.rateSource == null) {
    
      } else if ((current.rateSource != null && last.rateSource == null) || (current.rateSource == null && last.rateSource != null)) {
        diff.rateSource = current.rateSource;
      } else if (last.rateSource !== current.rateSource) {
        diff.rateSource = current.rateSource;
      }
    
      if (current.payer === null && last.payer === undefined) {
        diff.payer = current.payer;
      } else if (current.payer == null && last.payer == null) {
    
      } else if ((current.payer != null && last.payer == null) || (current.payer == null && last.payer != null)) {
        diff.payer = current.payer;
      } else if (!equals(last.payer, current.payer)) {
        diff.payer = current.payer;
      }
    
      if (current.settling === null && last.settling === undefined) {
        diff.settling = current.settling;
      } else if (current.settling == null && last.settling == null) {
    
      } else if ((current.settling != null && last.settling == null) || (current.settling == null && last.settling != null)) {
        diff.settling = current.settling;
      } else if (last.settling !== current.settling) {
        diff.settling = current.settling;
      }
    
      if (current.flag === null && last.flag === undefined) {
        diff.flag = current.flag;
      } else if (current.flag == null && last.flag == null) {
    
      } else if ((current.flag != null && last.flag == null) || (current.flag == null && last.flag != null)) {
        diff.flag = current.flag;
      } else if (!compareBooleans(last.flag, current.flag)) {
        diff.flag = current.flag;
      }
    
      if (current.askedBy === null && last.askedBy === undefined) {
        diff.askedBy = current.askedBy;
      } else if (current.askedBy == null && last.askedBy == null) {
    
      } else if ((current.askedBy != null && last.askedBy == null) || (current.askedBy == null && last.askedBy != null)) {
        diff.askedBy = current.askedBy;
      } else if (!equals(last.askedBy, current.askedBy)) {
        diff.askedBy = current.askedBy;
      }
    
      if (current.stop === null && last.stop === undefined) {
        diff.stop = current.stop;
      } else if (current.stop == null && last.stop == null) {
    
      } else if ((current.stop != null && last.stop == null) || (current.stop == null && last.stop != null)) {
        diff.stop = current.stop;
      } else if (last.stop !== current.stop) {
        diff.stop = current.stop;
      }
    
    if (options?.includeInverseSides) {
    }
      return diff;
    }
  },
  'snapshotGenerator-Expense': function(clone, cloneEmbeddable, convertToDatabaseValue_date, convertToDatabaseValue_amount, convertToDatabaseValue_rate, toArray, EntityIdentifier) {
    return function(entity) {
      const ret = {};
      if (typeof entity.id !== 'undefined') {
        ret.id = clone(entity.id);
      }
    
      if (typeof entity.place !== 'undefined') {
        ret.place = clone(entity.place);
      }
    
      if (typeof entity.date !== 'undefined') {
        ret.date = convertToDatabaseValue_date(entity.date);
      }
    
      if (typeof entity.item !== 'undefined') {
        ret.item = entity.item;
      }
    
      if (typeof entity.type !== 'undefined') {
        ret.type = entity.type;
      }
    
      if (typeof entity.amount !== 'undefined') {
        ret.amount = convertToDatabaseValue_amount(entity.amount);
      }
    
      if (typeof entity.currency !== 'undefined') {
        ret.currency = entity.currency;
      }
    
      if (typeof entity.pay !== 'undefined') {
        ret.pay = entity.pay;
      }
    
      if (typeof entity.rate !== 'undefined') {
        ret.rate = convertToDatabaseValue_rate(entity.rate);
      }
    
      if (typeof entity.rateSource !== 'undefined') {
        ret.rateSource = entity.rateSource;
      }
    
      if (typeof entity.payer !== 'undefined') {
        if (entity.payer === null) {
          ret.payer = null;
        } else if (entity.payer?.__helper.__identifier && !entity.payer.__helper.hasPrimaryKey()) {
          ret.payer = entity.payer?.__helper.__identifier;
        } else if (typeof entity.payer !== 'undefined') {
          ret.payer = toArray(entity.payer.__helper.getPrimaryKey(true));
        }
      }
    
      if (typeof entity.settling !== 'undefined') {
        ret.settling = entity.settling;
      }
    
      if (typeof entity.flag !== 'undefined') {
        ret.flag = entity.flag;
      }
    
      if (typeof entity.askedBy !== 'undefined') {
        if (entity.askedBy === null) {
          ret.askedBy = null;
        } else if (entity.askedBy?.__helper.__identifier && !entity.askedBy.__helper.hasPrimaryKey()) {
          ret.askedBy = entity.askedBy?.__helper.__identifier;
        } else if (typeof entity.askedBy !== 'undefined') {
          ret.askedBy = toArray(entity.askedBy.__helper.getPrimaryKey(true));
        }
      }
    
      if (typeof entity.stop !== 'undefined') {
        ret.stop = entity.stop;
      }
    
      return ret;
    }
  },
  'resultMapper-Expense': function(PolymorphicRef, convertDateToJSValue) {
    // compiled mapper for entity Expense
    return function(result) {
      const ret = {};
      const mapped = {};
      if (typeof result['代號'] !== 'undefined') {
        ret.id = result['代號'];
        mapped['代號'] = true;
      }
      if (typeof result['列'] !== 'undefined') {
        ret.place = result['列'];
        mapped['列'] = true;
      }
      if (typeof result['日期'] !== 'undefined') {
        ret.date = result['日期'] instanceof Date ? convertDateToJSValue(result['日期']) : result['日期'];
        mapped['日期'] = true;
      }
      if (typeof result['項目'] !== 'undefined') {
        ret.item = result['項目'];
        mapped['項目'] = true;
      }
      if (typeof result['類別'] !== 'undefined') {
        ret.type = result['類別'];
        mapped['類別'] = true;
      }
      if (typeof result['金額'] !== 'undefined') {
        ret.amount = result['金額'];
        mapped['金額'] = true;
      }
      if (typeof result['幣別'] !== 'undefined') {
        ret.currency = result['幣別'];
        mapped['幣別'] = true;
      }
      if (typeof result['付款方式'] !== 'undefined') {
        ret.pay = result['付款方式'];
        mapped['付款方式'] = true;
      }
      if (typeof result['匯率'] !== 'undefined') {
        ret.rate = result['匯率'];
        mapped['匯率'] = true;
      }
      if (typeof result['匯率來源'] !== 'undefined') {
        ret.rateSource = result['匯率來源'];
        mapped['匯率來源'] = true;
      }
      if (typeof result['誰先付'] !== 'undefined') {
        ret.payer = result['誰先付'];
        mapped['誰先付'] = true;
      }
      if (typeof result['怎麼結'] !== 'undefined') {
        ret.settling = result['怎麼結'];
        mapped['怎麼結'] = true;
      }
      if (typeof result['有人要多出'] !== 'undefined') {
        ret.flag = result['有人要多出'] == null ? result['有人要多出'] : !!result['有人要多出'];
        mapped['有人要多出'] = true;
      }
      if (typeof result['誰說有人要多出'] !== 'undefined') {
        ret.askedBy = result['誰說有人要多出'];
        mapped['誰說有人要多出'] = true;
      }
      if (typeof result['哪一站'] !== 'undefined') {
        ret.stop = result['哪一站'];
        mapped['哪一站'] = true;
      }
      for (let k in result) { if (Object.hasOwn(result, k) && !mapped[k] && ret[k] === undefined) ret[k] = result[k]; }
      return ret;
    }
  },
  'hydrator-Expense-reference-false': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError) {
    // compiled hydrator for entity Expense ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
    }
  },
  'hydrator-Expense-reference-true': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError) {
    // compiled hydrator for entity Expense ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
    }
  },
  'pkGetter-Expense': function(isEntityOrRef) {
    // compiled pk getter for entity Expense
    return function(entity) {
      return entity.id;
    }
  },
  'pkGetterConverted-Expense': function(isEntityOrRef) {
    // compiled pk getter (with converted custom types) for entity Expense
    return function(entity) {
      return entity.id;
    }
  },
  'pkSerializer-Expense': function(isEntityOrRef, getCompositeKeyValue, getPrimaryKeyHash) {
    // compiled pk serializer for entity Expense
    return function(entity) {
      return '' + entity.id;
    }
  },
  'hydrator-Debt-full-false': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError, convertToJSValue_amounts, convertToDatabaseValue_amounts) {
    // compiled hydrator for entity Debt ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
      if (data.from === null) {
        entity.from = null;
      } else if (typeof data.from !== 'undefined') {
        entity.from = data.from;
      }
      if (data.to === null) {
        entity.to = null;
      } else if (typeof data.to !== 'undefined') {
        entity.to = data.to;
      }
      if (data.amounts === null) {
        entity.amounts = null;
      } else if (typeof data.amounts !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_amounts(data.amounts);
          data.amounts = convertToDatabaseValue_amounts(value);
          entity.amounts = value;
        } else {
          entity.amounts = data.amounts;
        }
      }
    }
  },
  'hydrator-Debt-full-true': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError, convertToJSValue_amounts, convertToDatabaseValue_amounts) {
    // compiled hydrator for entity Debt ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
      if (data.from === null) {
        entity.from = null;
      } else if (typeof data.from !== 'undefined') {
        entity.from = data.from;
      }
      if (data.to === null) {
        entity.to = null;
      } else if (typeof data.to !== 'undefined') {
        entity.to = data.to;
      }
      if (data.amounts === null) {
        entity.amounts = null;
      } else if (typeof data.amounts !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_amounts(data.amounts);
          data.amounts = convertToDatabaseValue_amounts(value);
          entity.amounts = value;
        } else {
          entity.amounts = data.amounts;
        }
      }
    }
  },
  'comparator-Debt': function(compareArrays, compareBooleans, compareBuffers, compareObjects, equals) {
    // compiled comparator for entity Debt
    return function(last, current, options) {
      const diff = {};
      if (current.id === null && last.id === undefined) {
        diff.id = current.id;
      } else if (current.id == null && last.id == null) {
    
      } else if ((current.id != null && last.id == null) || (current.id == null && last.id != null)) {
        diff.id = current.id;
      } else if (!equals(last.id, current.id)) {
        diff.id = current.id;
      }
    
      if (current.from === null && last.from === undefined) {
        diff.from = current.from;
      } else if (current.from == null && last.from == null) {
    
      } else if ((current.from != null && last.from == null) || (current.from == null && last.from != null)) {
        diff.from = current.from;
      } else if (last.from !== current.from) {
        diff.from = current.from;
      }
    
      if (current.to === null && last.to === undefined) {
        diff.to = current.to;
      } else if (current.to == null && last.to == null) {
    
      } else if ((current.to != null && last.to == null) || (current.to == null && last.to != null)) {
        diff.to = current.to;
      } else if (last.to !== current.to) {
        diff.to = current.to;
      }
    
      if (current.amounts === null && last.amounts === undefined) {
        diff.amounts = current.amounts;
      } else if (current.amounts == null && last.amounts == null) {
    
      } else if ((current.amounts != null && last.amounts == null) || (current.amounts == null && last.amounts != null)) {
        diff.amounts = current.amounts;
      } else if (!equals(last.amounts, current.amounts)) {
        diff.amounts = current.amounts;
      }
    
    if (options?.includeInverseSides) {
    }
      return diff;
    }
  },
  'snapshotGenerator-Debt': function(clone, cloneEmbeddable, convertToDatabaseValue_amounts) {
    return function(entity) {
      const ret = {};
      if (typeof entity.id !== 'undefined') {
        ret.id = clone(entity.id);
      }
    
      if (typeof entity.from !== 'undefined') {
        ret.from = entity.from;
      }
    
      if (typeof entity.to !== 'undefined') {
        ret.to = entity.to;
      }
    
      if (typeof entity.amounts !== 'undefined') {
        ret.amounts = clone(convertToDatabaseValue_amounts(entity.amounts));
      }
    
      return ret;
    }
  },
  'resultMapper-Debt': function(PolymorphicRef) {
    // compiled mapper for entity Debt
    return function(result) {
      const ret = {};
      const mapped = {};
      if (typeof result.id !== 'undefined') {
        ret.id = result.id;
        mapped.id = true;
      }
      if (typeof result.from !== 'undefined') {
        ret.from = result.from;
        mapped.from = true;
      }
      if (typeof result.to !== 'undefined') {
        ret.to = result.to;
        mapped.to = true;
      }
      if (typeof result.amounts !== 'undefined') {
        ret.amounts = result.amounts;
        mapped.amounts = true;
      }
      for (let k in result) { if (Object.hasOwn(result, k) && !mapped[k] && ret[k] === undefined) ret[k] = result[k]; }
      return ret;
    }
  },
  'hydrator-Debt-reference-false': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError) {
    // compiled hydrator for entity Debt ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
    }
  },
  'hydrator-Debt-reference-true': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError) {
    // compiled hydrator for entity Debt ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
    }
  },
  'pkGetter-Debt': function(isEntityOrRef) {
    // compiled pk getter for entity Debt
    return function(entity) {
      return entity.id;
    }
  },
  'pkGetterConverted-Debt': function(isEntityOrRef) {
    // compiled pk getter (with converted custom types) for entity Debt
    return function(entity) {
      return entity.id;
    }
  },
  'pkSerializer-Debt': function(isEntityOrRef, getCompositeKeyValue, getPrimaryKeyHash) {
    // compiled pk serializer for entity Debt
    return function(entity) {
      return '' + entity.id;
    }
  },
  'hydrator-BankDay-full-false': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError, convertToJSValue_cash, convertToDatabaseValue_cash, convertToJSValue_card, convertToDatabaseValue_card) {
    // compiled hydrator for entity BankDay ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
      if (data.date === null) {
        entity.date = null;
      } else if (typeof data.date !== 'undefined') {
        entity.date = data.date;
      }
      if (data.cash === null) {
        entity.cash = null;
      } else if (typeof data.cash !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_cash(data.cash);
          data.cash = convertToDatabaseValue_cash(value);
          entity.cash = value;
        } else {
          entity.cash = data.cash;
        }
      }
      if (data.card === null) {
        entity.card = null;
      } else if (typeof data.card !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_card(data.card);
          data.card = convertToDatabaseValue_card(value);
          entity.card = value;
        } else {
          entity.card = data.card;
        }
      }
    }
  },
  'hydrator-BankDay-full-true': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError, convertToJSValue_cash, convertToDatabaseValue_cash, convertToJSValue_card, convertToDatabaseValue_card) {
    // compiled hydrator for entity BankDay ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
      if (data.date === null) {
        entity.date = null;
      } else if (typeof data.date !== 'undefined') {
        entity.date = data.date;
      }
      if (data.cash === null) {
        entity.cash = null;
      } else if (typeof data.cash !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_cash(data.cash);
          data.cash = convertToDatabaseValue_cash(value);
          entity.cash = value;
        } else {
          entity.cash = data.cash;
        }
      }
      if (data.card === null) {
        entity.card = null;
      } else if (typeof data.card !== 'undefined') {
        if (convertCustomTypes) {
          const value = convertToJSValue_card(data.card);
          data.card = convertToDatabaseValue_card(value);
          entity.card = value;
        } else {
          entity.card = data.card;
        }
      }
    }
  },
  'comparator-BankDay': function(compareArrays, compareBooleans, compareBuffers, compareObjects, equals) {
    // compiled comparator for entity BankDay
    return function(last, current, options) {
      const diff = {};
      if (current.id === null && last.id === undefined) {
        diff.id = current.id;
      } else if (current.id == null && last.id == null) {
    
      } else if ((current.id != null && last.id == null) || (current.id == null && last.id != null)) {
        diff.id = current.id;
      } else if (!equals(last.id, current.id)) {
        diff.id = current.id;
      }
    
      if (current.date === null && last.date === undefined) {
        diff.date = current.date;
      } else if (current.date == null && last.date == null) {
    
      } else if ((current.date != null && last.date == null) || (current.date == null && last.date != null)) {
        diff.date = current.date;
      } else if (last.date !== current.date) {
        diff.date = current.date;
      }
    
      if (current.cash === null && last.cash === undefined) {
        diff.cash = current.cash;
      } else if (current.cash == null && last.cash == null) {
    
      } else if ((current.cash != null && last.cash == null) || (current.cash == null && last.cash != null)) {
        diff.cash = current.cash;
      } else if (last.cash !== current.cash) {
        diff.cash = current.cash;
      }
    
      if (current.card === null && last.card === undefined) {
        diff.card = current.card;
      } else if (current.card == null && last.card == null) {
    
      } else if ((current.card != null && last.card == null) || (current.card == null && last.card != null)) {
        diff.card = current.card;
      } else if (last.card !== current.card) {
        diff.card = current.card;
      }
    
    if (options?.includeInverseSides) {
    }
      return diff;
    }
  },
  'snapshotGenerator-BankDay': function(clone, cloneEmbeddable, convertToDatabaseValue_cash, convertToDatabaseValue_card) {
    return function(entity) {
      const ret = {};
      if (typeof entity.id !== 'undefined') {
        ret.id = clone(entity.id);
      }
    
      if (typeof entity.date !== 'undefined') {
        ret.date = entity.date;
      }
    
      if (typeof entity.cash !== 'undefined') {
        ret.cash = convertToDatabaseValue_cash(entity.cash);
      }
    
      if (typeof entity.card !== 'undefined') {
        ret.card = convertToDatabaseValue_card(entity.card);
      }
    
      return ret;
    }
  },
  'resultMapper-BankDay': function(PolymorphicRef) {
    // compiled mapper for entity BankDay
    return function(result) {
      const ret = {};
      const mapped = {};
      if (typeof result.id !== 'undefined') {
        ret.id = result.id;
        mapped.id = true;
      }
      if (typeof result.date !== 'undefined') {
        ret.date = result.date;
        mapped.date = true;
      }
      if (typeof result.cash !== 'undefined') {
        ret.cash = result.cash;
        mapped.cash = true;
      }
      if (typeof result.card !== 'undefined') {
        ret.card = result.card;
        mapped.card = true;
      }
      for (let k in result) { if (Object.hasOwn(result, k) && !mapped[k] && ret[k] === undefined) ret[k] = result[k]; }
      return ret;
    }
  },
  'hydrator-BankDay-reference-false': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError) {
    // compiled hydrator for entity BankDay ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
    }
  },
  'hydrator-BankDay-reference-true': function(isPrimaryKey, isEntity, isScalarReference, Collection, Reference, PolymorphicRef, ValidationError) {
    // compiled hydrator for entity BankDay ( normalized)
    return function(entity, data, factory, newEntity, convertCustomTypes, schema, parentSchema, normalizeAccessors) {
      if (data.id === null) {
        entity.id = null;
      } else if (typeof data.id !== 'undefined') {
        entity.id = data.id;
      }
    }
  },
  'pkGetter-BankDay': function(isEntityOrRef) {
    // compiled pk getter for entity BankDay
    return function(entity) {
      return entity.id;
    }
  },
  'pkGetterConverted-BankDay': function(isEntityOrRef) {
    // compiled pk getter (with converted custom types) for entity BankDay
    return function(entity) {
      return entity.id;
    }
  },
  'pkSerializer-BankDay': function(isEntityOrRef, getCompositeKeyValue, getPrimaryKeyHash) {
    // compiled pk serializer for entity BankDay
    return function(entity) {
      return '' + entity.id;
    }
  }
};
