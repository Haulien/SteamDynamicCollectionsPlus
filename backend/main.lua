local logger     = require("logger")
local millennium = require("millennium")
local patches    = require("patches")

local function on_load()
    logger:info("Dynamic Collections Plus loaded (Millennium " .. millennium.version() .. ")")
    millennium.ready()
end

local function on_unload()
    logger:info("Dynamic Collections Plus unloaded")
end

local function on_frontend_loaded()
    logger:info("Steam UI loaded")
end

return {
    on_load = on_load,
    on_unload = on_unload,
    on_frontend_loaded = on_frontend_loaded,
    patches = patches,
}
