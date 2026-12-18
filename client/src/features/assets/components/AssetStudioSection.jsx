import { useCallback, useEffect, useState } from 'react';
import { Check, RefreshCw, Save, Sparkles } from 'lucide-react';
import { useToast } from '../../../app/providers/ToastProvider';
import Alert from '../../../components/common/Alert';
import Spinner from '../../../components/common/Spinner';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '../../../components/ui/tabs';
import { extractApiError } from '../../../lib/apiClient';
import {
  buildDraftKey,
  clearDraft,
  readDraft,
  writeDraft,
} from '../../../lib/draftStorage';
import { formatRecommendationChannel } from '../../campaigns/utils/campaignFormatters';
import {
  AdCopyPreview,
  LandingPagePreview,
  RegistrationFormPreview,
} from '../previews/AssetPreviews';
import {
  approveCampaignAsset,
  fetchCampaignAssets,
  generateCampaignAssets,
  regenerateCampaignAsset,
  updateCampaignAsset,
} from '../services/assetApi';
import AdCopyEditor from './AdCopyEditor';
import LandingPageEditor from './LandingPageEditor';
import RegistrationFormEditor from './RegistrationFormEditor';

const TABS = [
  { key: 'AD_COPY', label: 'Ad Copy' },
  { key: 'LANDING_PAGE', label: 'Landing Page' },
  { key: 'REGISTRATION_FORM', label: 'Registration Form' },
];

export default function AssetStudioSection({
  campaign,
  onAssetsChanged,
  onAssetSnapshotChange,
}) {
  const toast = useToast();
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [activeTab, setActiveTab] = useState('AD_COPY');
  const [selectedAdAssetId, setSelectedAdAssetId] = useState(null);
  const [draftContent, setDraftContent] = useState(null);
  const [hasLocalDraft, setHasLocalDraft] = useState(false);
  const [restoredFromCache, setRestoredFromCache] = useState(false);
  const [error, setError] = useState('');
  const [validationErrors, setValidationErrors] = useState([]);
  const [infoMessage, setInfoMessage] = useState('');

  const isCampaignApproved = campaign.status === 'APPROVED';
  const isCampaignLaunched =
    campaign.status === 'LAUNCHED' || campaign.launchStatus === 'LAUNCHED';

  const loadAssets = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchCampaignAssets(campaign.id);
      const list = res.data || [];
      setAssets(list);
      const firstAd = list.find((a) => a.assetType === 'AD_COPY');
      if (firstAd) {
        setSelectedAdAssetId((prev) =>
          list.some((a) => a.id === prev) ? prev : firstAd.id
        );
      }
    } catch (err) {
      const { message } = extractApiError(err, 'Unable to load campaign assets.');
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [campaign.id]);

  useEffect(() => {
    loadAssets();
  }, [loadAssets]);

  const adCopyAssets = assets.filter((a) => a.assetType === 'AD_COPY');
  const activeAsset =
    activeTab === 'AD_COPY'
      ? adCopyAssets.find((a) => a.id === selectedAdAssetId) || adCopyAssets[0] || null
      : assets.find((a) => a.assetType === activeTab) || null;

  // Sync draftContent whenever activeAsset changes, restoring valid local drafts only for unlocked DRAFT assets
  useEffect(() => {
    if (!activeAsset) {
      setDraftContent(null);
      setHasLocalDraft(false);
      setRestoredFromCache(false);
      setValidationErrors([]);
      return;
    }

    const assetDraftKey = buildDraftKey('campaign', campaign.id, 'asset', activeAsset.id);

    if (activeAsset.status === 'APPROVED' || isCampaignLaunched) {
      clearDraft(assetDraftKey);
      setDraftContent(activeAsset.content);
      setHasLocalDraft(false);
      setRestoredFromCache(false);
      setValidationErrors(activeAsset.validationErrors || []);
      return;
    }

    const restored = readDraft(assetDraftKey, {
      serverUpdatedAt: activeAsset.updatedAt,
      serverVersion: activeAsset.version,
    });

    if (restored.status === 'restored' && restored.data) {
      setDraftContent(restored.data);
      setHasLocalDraft(true);
      setRestoredFromCache(true);
    } else {
      setDraftContent(activeAsset.content);
      setHasLocalDraft(false);
      setRestoredFromCache(false);
    }

    setValidationErrors(activeAsset.validationErrors || []);
  }, [activeAsset, campaign.id, isCampaignLaunched]);

  const handleDraftChange = useCallback(
    (nextContent) => {
      setDraftContent(nextContent);
      if (!activeAsset || activeAsset.status === 'APPROVED' || isCampaignLaunched) {
        return;
      }

      const assetDraftKey = buildDraftKey('campaign', campaign.id, 'asset', activeAsset.id);
      const isSameAsServer =
        JSON.stringify(nextContent) === JSON.stringify(activeAsset.content);

      if (isSameAsServer) {
        clearDraft(assetDraftKey);
        setHasLocalDraft(false);
        setRestoredFromCache(false);
      } else {
        writeDraft(assetDraftKey, nextContent, {
          serverUpdatedAt: activeAsset.updatedAt,
          serverVersion: activeAsset.version,
        });
        setHasLocalDraft(true);
      }
    },
    [activeAsset, campaign.id, isCampaignLaunched]
  );

  const handleDiscardAssetDraft = () => {
    if (!activeAsset) return;
    const assetDraftKey = buildDraftKey('campaign', campaign.id, 'asset', activeAsset.id);
    clearDraft(assetDraftKey);
    setDraftContent(activeAsset.content);
    setHasLocalDraft(false);
    setRestoredFromCache(false);
    toast.info('Unsaved asset draft discarded.');
  };

  const replaceAssetInState = (updatedAsset) => {
    const assetDraftKey = buildDraftKey('campaign', campaign.id, 'asset', updatedAsset.id);
    clearDraft(assetDraftKey);
    setHasLocalDraft(false);
    setRestoredFromCache(false);
    setAssets((prev) =>
      prev.map((item) => (item.id === updatedAsset.id ? updatedAsset : item))
    );
    setDraftContent(updatedAsset.content);
    setValidationErrors(updatedAsset.validationErrors || []);
  };

  const handleGenerateAll = async () => {
    setGenerating(true);
    setError('');
    setInfoMessage('');
    try {
      const res = await generateCampaignAssets(campaign.id);
      const list = res.data || [];
      for (const item of assets) {
        clearDraft(buildDraftKey('campaign', campaign.id, 'asset', item.id));
      }
      setAssets(list);
      const firstAd = list.find((a) => a.assetType === 'AD_COPY');
      if (firstAd) setSelectedAdAssetId(firstAd.id);
      const providerLabel =
        res.provider === 'llm' ? 'LangChain Gemini LLM' : 'Template generator';
      const msg = `Generated ${list.length} campaign assets using ${providerLabel}${
        res.fallbackUsed ? ' (fallback used)' : ''
      }.`;
      setInfoMessage(msg);
      toast.success(msg);
      if (onAssetsChanged) onAssetsChanged();
    } catch (err) {
      const { message } = extractApiError(err, 'Unable to generate campaign assets.');
      setError(message);
      toast.error(message);
    } finally {
      setGenerating(false);
    }
  };

  const handleSave = async () => {
    if (!activeAsset || !draftContent) return;
    setBusyAction(true);
    setError('');
    setInfoMessage('');
    try {
      const res = await updateCampaignAsset(campaign.id, activeAsset.id, draftContent);
      replaceAssetInState(res.data);
      setInfoMessage('Draft changes saved.');
      toast.success('Asset draft saved.');
      if (onAssetsChanged) onAssetsChanged();
    } catch (err) {
      const { message } = extractApiError(err, 'Failed to save asset changes.');
      setError(message);
      toast.error(message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleRegenerate = async () => {
    if (!activeAsset) return;
    setBusyAction(true);
    setError('');
    setInfoMessage('');
    try {
      const res = await regenerateCampaignAsset(campaign.id, activeAsset.id);
      replaceAssetInState(res.data);
      const msg = `Regenerated as draft v${res.data.version}.`;
      setInfoMessage(msg);
      toast.info(msg);
      if (onAssetsChanged) onAssetsChanged();
    } catch (err) {
      const { message } = extractApiError(err, 'Failed to regenerate asset.');
      setError(message);
      toast.error(message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleApprove = async () => {
    if (!activeAsset) return;
    setBusyAction(true);
    setError('');
    setInfoMessage('');
    try {
      if (hasLocalDraft) {
        await updateCampaignAsset(campaign.id, activeAsset.id, draftContent);
      }
      const res = await approveCampaignAsset(campaign.id, activeAsset.id);
      replaceAssetInState(res.data);
      setInfoMessage('Asset approved.');
      toast.success('Asset approved.');
      if (onAssetsChanged) onAssetsChanged();
    } catch (err) {
      const serverErrors = err?.response?.data?.errors;
      if (Array.isArray(serverErrors) && serverErrors.length > 0) {
        setValidationErrors(serverErrors);
      }
      const { message } = extractApiError(err, 'Asset approval failed.');
      setError(message);
      toast.error(message);
    } finally {
      setBusyAction(false);
    }
  };

  const isAssetApproved = activeAsset?.status === 'APPROVED';
  const approvedAssetsCount = assets.filter((item) => item.status === 'APPROVED').length;

  useEffect(() => {
    if (!loading && onAssetSnapshotChange) {
      onAssetSnapshotChange({
        assets,
        generatingAssets: generating,
      });
    }
  }, [loading, assets, generating, onAssetSnapshotChange]);

  return (
    <Card id="section-asset-studio" className="scroll-mt-24">
      <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>Campaign Asset Studio</CardTitle>
            {assets.length > 0 && (
              <Badge variant={approvedAssetsCount === assets.length ? 'success' : 'warning'}>
                {approvedAssetsCount} of {assets.length} approved
              </Badge>
            )}
          </div>
          <CardDescription className="mt-1">
            Review, edit, preview, and approve Ad Copy, Landing Page, and Registration Form assets.
          </CardDescription>
        </div>

        <Button
          onClick={handleGenerateAll}
          disabled={!isCampaignApproved || generating || loading}
        >
          {generating ? (
            <Spinner size="sm" label="Generating assets..." />
          ) : assets.length > 0 ? (
            <>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Regenerate All Assets
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Generate Campaign Assets
            </>
          )}
        </Button>
      </CardHeader>

      <CardContent className="space-y-5">
        {!isCampaignApproved && !isCampaignLaunched && (
          <Alert
            variant="warning"
            message="Asset Studio unlocks once the campaign plan is approved in the review step above."
          />
        )}

        {isCampaignLaunched && (
          <Alert
            variant="info"
            message="This campaign has been launched. All approved assets are locked to preserve launch integrity."
          />
        )}

        <div className="space-y-3">
          <Alert variant="success" message={infoMessage} />
          <Alert variant="error" message={error} />
        </div>

        {loading ? (
          <div className="py-10">
            <Spinner label="Loading Campaign Asset Studio..." />
          </div>
        ) : assets.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center">
            <p className="text-sm font-semibold text-slate-900">No campaign assets generated yet</p>
            <p className="mt-1 text-sm text-slate-600">
              {isCampaignApproved
                ? 'Click Generate Campaign Assets to create structured Ad Copy, Landing Page, and Registration Form drafts.'
                : 'Approve your selected campaign plan first, then generate campaign assets.'}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            <Tabs
              value={activeTab}
              onValueChange={(nextTab) => {
                setActiveTab(nextTab);
                setError('');
                setInfoMessage('');
              }}
            >
              <TabsList>
                {TABS.map((tab) => (
                  <TabsTrigger key={tab.key} value={tab.key}>
                    {tab.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>

          {activeTab === 'AD_COPY' && adCopyAssets.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Channel:
              </span>
              {adCopyAssets.map((ad) => (
                <button
                  key={ad.id}
                  type="button"
                  onClick={() => {
                    setSelectedAdAssetId(ad.id);
                    setError('');
                    setInfoMessage('');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    activeAsset?.id === ad.id
                      ? 'border-indigo-400 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>{formatRecommendationChannel(ad.channel)}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                      ad.status === 'APPROVED'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {ad.status}
                  </span>
                </button>
              ))}
            </div>
          )}

          {activeAsset && draftContent && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${
                      isAssetApproved
                        ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                        : 'bg-amber-50 text-amber-800 ring-amber-200'
                    }`}
                  >
                    {activeAsset.status}
                  </span>
                  <span className="text-xs font-medium text-slate-600">
                    Version {activeAsset.version}
                  </span>
                  {activeAsset.approvalHistory?.length > 0 && (
                    <span className="text-xs text-slate-500">
                      ({activeAsset.approvalHistory.length} prior approved{' '}
                      {activeAsset.approvalHistory.length === 1 ? 'version' : 'versions'})
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {!isAssetApproved && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleSave}
                      disabled={busyAction}
                    >
                      <Save className="h-3.5 w-3.5" aria-hidden="true" />
                      Save Changes
                    </Button>
                  )}

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleRegenerate}
                    disabled={busyAction || isCampaignLaunched}
                    className="border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 hover:text-indigo-800"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Regenerate
                  </Button>

                  {!isAssetApproved && (
                    <Button
                      variant="success"
                      size="sm"
                      onClick={handleApprove}
                      disabled={busyAction}
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Approve Asset
                    </Button>
                  )}
                </div>
              </div>

              {hasLocalDraft && !isAssetApproved && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
                  <span>
                    {restoredFromCache
                      ? 'Unsaved edits for this asset were restored from your local browser draft.'
                      : 'Unsaved edits are preserved locally. Click Save Changes or Approve Asset to persist to the server.'}
                  </span>
                  <button
                    type="button"
                    onClick={handleDiscardAssetDraft}
                    disabled={busyAction}
                    className="font-semibold text-amber-950 underline hover:text-amber-700"
                  >
                    Discard draft
                  </button>
                </div>
              )}

              {isAssetApproved && (
                <Alert
                  variant="info"
                  message="This asset version is approved and locked against edits. Click Regenerate to create a new editable draft version while preserving approval history."
                />
              )}

              {validationErrors.length > 0 && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
                >
                  <p className="font-semibold">Asset Validation Errors (Approval Blocked)</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs">
                    {validationErrors.map((msg) => (
                      <li key={msg}>{msg}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid gap-6 lg:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h4 className="mb-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Structured Editor
                  </h4>

                  {activeTab === 'AD_COPY' && (
                    <AdCopyEditor
                      draft={draftContent}
                      onChange={handleDraftChange}
                      disabled={isAssetApproved || busyAction}
                    />
                  )}
                  {activeTab === 'LANDING_PAGE' && (
                    <LandingPageEditor
                      draft={draftContent}
                      onChange={handleDraftChange}
                      disabled={isAssetApproved || busyAction}
                    />
                  )}
                  {activeTab === 'REGISTRATION_FORM' && (
                    <RegistrationFormEditor
                      draft={draftContent}
                      onChange={handleDraftChange}
                      disabled={isAssetApproved || busyAction}
                    />
                  )}
                </div>

                <div className="space-y-3">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Live Preview
                  </h4>

                  {activeTab === 'AD_COPY' && <AdCopyPreview content={draftContent} />}
                  {activeTab === 'LANDING_PAGE' && <LandingPagePreview content={draftContent} />}
                  {activeTab === 'REGISTRATION_FORM' && (
                    <RegistrationFormPreview content={draftContent} />
                  )}
                </div>
              </div>
            </div>
          )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
