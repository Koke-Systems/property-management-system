// ================================================================
// CLASS PARAM - System Parameters Management Library
// ================================================================
// PURPOSE: Handles all system parameter operations including:
// 1. CRUD operations for system parameters
// 2. Redis caching for performance
// 3. Parameter retrieval with cache fallback
// 4. Async/await support for all operations
// ================================================================

const Param = require("../db_schema/parameter");
const moment = require("moment");
const {
  RedisUpsertObjectAsync,
  RedisGetObjectAsync,
} = require("../services/cacheService");

// ================================================================
// HELPER: Create Parameter (Internal)
// ================================================================
// PURPOSE: Creates a new parameter in the database
// PARAMETERS:
//   - Object: Parameter data object
// RETURNS: { SavedDoc: param } or { Err: error }
// ================================================================

async function _CreateParameter(Object) {
    try {
        const SavedDoc = await Param.create(Object);
        if (SavedDoc) {
            return { SavedDoc: SavedDoc };
        } else {
            return { SavedDoc: null };
        }
    } catch (err) {
        return { Err: err };
    }
}

// ================================================================
// MAIN EXPORT CLASS: SysParams
// ================================================================
// PURPOSE: Provides all system parameter management functionality
// USAGE:
//   const ParamLib = require("./lib/classParam");
//   const param = new ParamLib();
//   const result = await param.FindOneAsync({ ParameterName: "Settings" });
// ================================================================

module.exports = class SysParams {
    constructor() {}

    // ================================================================
    // CREATE METHODS
    // ================================================================

    /**
     * Create a new parameter (Callback version - Legacy)
     * USAGE: param.New(Object, callback)
     * RETURNS: { SavedDoc: param } or { Err: error }
     */
    New(Object, callback) {
        _CreateParameter(Object, function(Resp) {
            return callback(Resp);
        });
    }

    /**
     * Create a new parameter (Async version)
     * USAGE: const result = await param.NewAsync(Object)
     * RETURNS: { SavedDoc: param } or { Err: error }
     */
    async NewAsync(Object) {
        return await _CreateParameter(Object);
    }

    // ================================================================
    // READ / FIND METHODS (Callback)
    // ================================================================

    /**
     * Find single parameter by key-value pair (Callback)
     * USAGE: param.FindOne({ ParameterName: "Settings" }, callback)
     * RETURNS: { Err: null, Param: param } or { Err: null, Param: null }
     */
    FindOne(KeyValuePair, callback) {
        Param.findOne(KeyValuePair, function(err, Param) {
            if (err) {
                return callback({ Err: err, Param: null });
            } else {
                if (Param) {
                    return callback({ Err: null, Param: Param });
                } else {
                    return callback({ Err: null, Param: null });
                }
            }
        });
    }

    /**
     * Find multiple parameters by key-value pair (Callback)
     * USAGE: param.Find({ Category: "System" }, callback)
     * RETURNS: { Err: null, Params: [...] } or { Err: null, Params: null }
     */
    Find(KeyValuePair, callback) {
        Param.find(KeyValuePair, function(err, Params) {
            if (err) {
                console.log(
                    "Error in Finding System Parameter " +
                    JSON.stringify(KeyValuePair) +
                    " : " +
                    err,
                );
                return callback({ Err: err, Params: null });
            } else {
                if (Params.length > 0) {
                    return callback({ Err: null, Params: Params });
                } else {
                    return callback({ Err: null, Params: null });
                }
            }
        });
    }

    // ================================================================
    // READ / FIND METHODS (Async)
    // ================================================================

    /**
     * Find multiple parameters by key-value pair (Async)
     * USAGE: const result = await param.FindAsync({ Category: "System" })
     * RETURNS: { Result: [...] } or { Error: error }
     */
    async FindAsync(KeyValuePair) {
        try {
            var collection = await Param.find(KeyValuePair);
            return { Result: collection };
        } catch (error) {
            return { Error: error.message };
        }
    }

    /**
     * Find single parameter by key-value pair (Async)
     * USAGE: const result = await param.FindOneAsync({ ParameterName: "Settings" })
     * RETURNS: { Result: param } or { Error: error }
     */
    async FindOneAsync(KeyValuePair) {
        try {
            var collection = await Param.findOne(KeyValuePair);
            return { Result: collection };
        } catch (error) {
            return { Error: error.message };
        }
    }

    // ================================================================
    // UPDATE METHODS (Callback)
    // ================================================================

    /**
     * Update parameter with nested fields (Callback)
     * USAGE: param.Update(updatedParam, callback)
     * RETURNS: { SavedDoc: param } or { SavedDoc: null }
     */
    Update(UpdateObject, callback) {
        if (UpdateObject) {
            UpdateObject.markModified('Fields');
            UpdateObject.save(function(err, savedDoc) {
                return callback({ SavedDoc: savedDoc });
            });
        } else {
            return callback({ SavedDoc: null });
        }
    }

    // ================================================================
    // UPDATE METHODS (Async)
    // ================================================================

    /**
     * Update parameter with nested fields (Async)
     * USAGE: const result = await param.UpdateAsync(updatedParam)
     * RETURNS: { Result: "success" } or { Error: error }
     * 
     * NOTE: Uses markModified('Fields') for nested field updates
     */
    async UpdateAsync(updateObject) {
        if (!updateObject) {
            return null;
        }
        try {
            await updateObject.markModified('Fields');
            var updateResult = await updateObject.save();
            return { Result: "success" };
        } catch (error) {
            return { Error: error.message };
        }
    }

    /**
     * Update parameter using replaceOne (Async)
     * USAGE: const result = await param.UpdateOneAsync(updatedParam)
     * RETURNS: { Result: "success" } or { Result: "failed" } or { Error: error }
     * 
     * NOTE: Replaces entire document, good for full updates
     */
    async UpdateOneAsync(updateObject) {
        if (!updateObject) {
            return null;
        }
        try {
            const filter = { _id: updateObject._id };
            var result = await Param.replaceOne(filter, updateObject);
            
            if (result.modifiedCount > 0) {
                return { Result: "success" };
            } else {
                return { Result: "failed" };
            }
        } catch (error) {
            return { Error: error.message };
        }
    }

    // ================================================================
    // CACHED METHODS (Redis)
    // ================================================================

    /**
     * Get parameter with Redis caching (Async)
     * USAGE: const param = await param.GetParamCachedAsync("Settings")
     * 
     * HOW IT WORKS:
     *   1. Check Redis cache for parameter
     *   2. If found, return cached version
     *   3. If not found, query database
     *   4. Store result in Redis cache for future requests
     * 
     * RETURNS: parameter object or null
     */
    async GetParamCachedAsync(parameterName) {
        if (!parameterName) return null;

        // ---- STEP 1: Check Redis cache ----
        var params = await RedisGetObjectAsync("PARAMS", parameterName);
        if (params) {
            console.log(`Cache HIT: ${parameterName}`);
            return params;
        }

        // ---- STEP 2: Cache miss - query database ----
        console.log(`Cache MISS: ${parameterName} - Querying database`);
        var result = await this.FindOneAsync({ ParameterName: parameterName });

        // ---- STEP 3: Store in cache if found ----
        if (result.Result) {
            await RedisUpsertObjectAsync("PARAMS", result.Result, parameterName);
            console.log(`Cached: ${parameterName}`);
            return result.Result;
        } else {
            console.log(`Parameter not found: ${parameterName}`);
            return null;
        }
    }

    /**
     * Update parameter and refresh Redis cache (Async)
     * USAGE: const result = await param.UpdateParamCachedAsync(updatedParam)
     * 
     * HOW IT WORKS:
     *   1. Update parameter in database
     *   2. Update parameter in Redis cache
     *   3. Returns parameter name on success
     * 
     * RETURNS: parameter name or null
     */
    async UpdateParamCachedAsync(params) {
        if (!params) return null;

        try {
            // ---- STEP 1: Update in database ----
            const updateResult = await this.UpdateOneAsync(params);
            if (updateResult.Error) {
                console.log(`Update failed: ${updateResult.Error}`);
                return null;
            }

            // ---- STEP 2: Update in Redis cache ----
            await RedisUpsertObjectAsync("PARAMS", params, params.ParameterName);
            console.log(`Cache updated: ${params.ParameterName}`);

            return params.ParameterName;
        } catch (error) {
            console.log(`Error in UpdateParamCachedAsync: ${error.message}`);
            return null;
        }
    }

    // ================================================================
    // BULK OPERATIONS (Async)
    // ================================================================

    /**
     * Get multiple parameters by category with caching
     * USAGE: const params = await param.GetParamsByCategoryAsync("System")
     * RETURNS: Array of parameters or null
     */
    async GetParamsByCategoryAsync(category) {
        if (!category) return null;

        // Try cache first
        const cacheKey = `CATEGORY_${category}`;
        var cached = await RedisGetObjectAsync("PARAMS", cacheKey);
        if (cached) {
            return cached;
        }

        // Query database
        const result = await this.FindAsync({ Category: category });
        if (result.Result && result.Result.length > 0) {
            await RedisUpsertObjectAsync("PARAMS", result.Result, cacheKey);
            return result.Result;
        }

        return null;
    }

    /**
     * Refresh all parameters in cache
     * USAGE: await param.RefreshCacheAsync()
     */
    async RefreshCacheAsync() {
        try {
            const result = await this.FindAsync({});
            if (result.Result && result.Result.length > 0) {
                for (let param of result.Result) {
                    await RedisUpsertObjectAsync("PARAMS", param, param.ParameterName);
                }
                console.log(`Cache refreshed: ${result.Result.length} parameters`);
                return { Success: true, Count: result.Result.length };
            }
            return { Success: false, Count: 0 };
        } catch (error) {
            return { Success: false, Error: error.message };
        }
    }
};