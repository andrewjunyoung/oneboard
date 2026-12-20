local ACCEPTED, NOOP = 1, 2
local SCAN_LIMIT = 50

local function is_word(text)
  return utf8.len(text) ~= nil and utf8.len(text) > 1
end

local function first_word_index(segment)
  local count = segment.menu:prepare(SCAN_LIMIT)
  for index = 0, count - 1 do
    if is_word(segment:get_candidate_at(index).text) then return index end
  end
  return nil
end

local function processor(key, env)
  if key:release() or key:repr() ~= "Tab" then return NOOP end
  local context = env.engine.context
  if not context:is_composing() then return NOOP end
  if not context:has_menu() then return ACCEPTED end
  local index = first_word_index(context.composition:back())
  if index then context:select(index) end
  return ACCEPTED
end

return processor
