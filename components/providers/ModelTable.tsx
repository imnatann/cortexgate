"use client";

import { saveModelSettings } from "@/app/providers/actions";
import { compactTokens, usd } from "@/lib/format";
import type { ProviderSettings } from "@/lib/providers/settings";
import s from "../../app/providers/providers.module.css";

interface ModelTableProps {
  provider: ProviderSettings;
}

export default function ModelTable({ provider }: ModelTableProps) {
  return (
    <section className={s.card} aria-labelledby="provider-models-heading">
      <div className={s.cardHead}>
        <div>
          <h3 className={s.cardTitle} id="provider-models-heading">
            Models
          </h3>
          <p className={s.cardNote}>
            Serving and ask percentage save per model. Market prices are per 1M
            tokens.
          </p>
        </div>
        <span className={s.cardCount}>
          {provider.models.length} {provider.models.length === 1 ? "model" : "models"}
        </span>
      </div>

      {provider.models.length === 0 ? (
        <p className={s.empty}>No models reported by this upstream yet.</p>
      ) : (
        <div className={s.tableWrap}>
          <table className={s.table}>
            <thead>
              <tr>
                <th scope="col">Model</th>
                <th scope="col">Serving</th>
                <th scope="col" className={s.num}>
                  Ask
                </th>
                <th scope="col" className={s.num}>
                  Market in
                </th>
                <th scope="col" className={s.num}>
                  Market out
                </th>
                <th scope="col" className={s.num}>
                  Earnings
                </th>
                <th scope="col" className={s.num}>
                  Requests
                </th>
                <th scope="col" className={s.num}>
                  Tokens
                </th>
                <th scope="col" className={s.num}>
                  Cached
                </th>
                <th scope="col">
                  <span className="cg-visually-hidden">Save</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {provider.models.map((model, index) => {
                const formId = `provider-model-${provider.id}-${index}`;
                return (
                  <tr key={model.modelId}>
                    <td className={s.labelCell}>{model.modelId}</td>
                    <td>
                      <form id={formId} action={saveModelSettings} className={s.rowForm}>
                        <input type="hidden" name="providerId" value={provider.id} />
                        <input type="hidden" name="modelId" value={model.modelId} />
                      </form>
                      <input
                        className={s.checkbox}
                        type="checkbox"
                        name="serving"
                        form={formId}
                        defaultChecked={model.serving}
                        aria-label={`Serve ${model.modelId}`}
                        onChange={(event) => event.currentTarget.form?.requestSubmit()}
                      />
                    </td>
                    <td className={s.num}>
                      <input
                        className={`input ${s.pctInput}`}
                        type="number"
                        name="askPct"
                        form={formId}
                        min={50}
                        max={99.9}
                        step={0.1}
                        defaultValue={model.askPct}
                        aria-label={`Ask percentage for ${model.modelId}`}
                      />
                    </td>
                    <td className={s.num}>{usd(model.marketIn)}</td>
                    <td className={s.num}>{usd(model.marketOut)}</td>
                    <td className={s.num}>{usd(model.earnings)}</td>
                    <td className={s.num}>{compactTokens(model.requests)}</td>
                    <td className={s.num}>{compactTokens(model.tokens)}</td>
                    <td className={s.num}>{compactTokens(model.cachedTokens)}</td>
                    <td className={s.num}>
                      <button type="submit" form={formId} className="btn btn-outline">
                        Save
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
