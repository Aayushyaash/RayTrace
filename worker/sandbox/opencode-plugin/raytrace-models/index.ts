import { Model, Plugin, Provider } from "@opencode/plugin"
import { classifyCatalog } from "./catalog.js"

const chatProvider = Provider.ID.make("raytace")
const responsesProvider = Provider.ID.make("raytace-responses")

function openCodeModel(providerID, item) {
  const model = {
    ...Model.Info.default(providerID, Model.ID.make(item.id)),
    name: item.name,
    modelID: Model.ID.make(item.modelID || item.id),
  }
  if (item.limit) model.limit = item.limit
  return model
}

function alias(providerID, name) {
  return {
    ...Model.Info.default(providerID, Model.ID.make("raytace")),
    name,
    modelID: Model.ID.make("raytace"),
  }
}

export default Plugin.define({
  id: "raytrace-models",
  async setup(ctx) {
    try {
      const base = process.env.OPENAI_BASE_URL || process.env.RAYTRACE_BRIDGE_URL
      if (!base) return
      const key = process.env.OPENCODE_API_KEY || process.env.OPENAI_API_KEY
      const headers = { "user-agent": "raytrace-sandbox" }
      if (key) headers.authorization = `Bearer ${key}`
      const response = await fetch(`${base.replace(/\/$/, "")}/models`, {
        headers,
        signal: AbortSignal.timeout(3000),
      })
      if (!response.ok) return
      const payload = await response.json()
      const { chat, responses } = classifyCatalog(payload.data)
      if (!chat.length && !responses.length) return

      await ctx.provider.transform((editor) => {
        editor.models.set(chatProvider, [
          alias(chatProvider, "RayTrace"),
          ...chat.map((item) => openCodeModel(chatProvider, item)),
        ])
        editor.models.set(responsesProvider, [
          alias(responsesProvider, "RayTrace (Responses)"),
          ...responses.map((item) => openCodeModel(responsesProvider, item)),
        ])
      })
    } catch {
      // Static config is the fallback; discovery must never block OpenCode.
    }
  },
})
