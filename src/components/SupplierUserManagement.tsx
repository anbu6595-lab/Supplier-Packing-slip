import React, { useState } from 'react';
import { UserPlus, Edit3, Trash2, KeyRound, X, Check, Users } from 'lucide-react';
import { UserAccount } from '../types';
import {
  createSupplierAccount,
  hashPin,
  isValidFourDigitPin,
  normalizeUsername,
} from '../utils/auth';
import { loadMasterParts, loadPackingSlips } from '../utils/storage';
import { ConfirmModal } from './ConfirmModal';

interface SupplierUserManagementProps {
  accounts: UserAccount[];
  onSaveAccounts: (accounts: UserAccount[]) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const SupplierUserManagement: React.FC<SupplierUserManagementProps> = ({
  accounts,
  onSaveAccounts,
  onNotify,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [pin, setPin] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<UserAccount | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setUsername('');
    setDisplayName('');
    setPin('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUsername = normalizeUsername(username);
    const cleanDisplay = displayName.trim() || cleanUsername;
    const cleanPin = pin.trim();

    if (!cleanUsername) {
      onNotify('Enter Username / பயனர் பெயரை உள்ளிடவும்', 'error');
      return;
    }

    const duplicate = accounts.find(
      (a) => normalizeUsername(a.username) === cleanUsername && a.id !== editingId
    );
    if (duplicate) {
      onNotify(`Username ${cleanUsername} already exists / ஏற்கனவே உள்ளது`, 'error');
      return;
    }

    if (editingId) {
      if (cleanPin && !isValidFourDigitPin(cleanPin)) {
        onNotify('PIN must be exactly 4 digits / 4-இலக்க PIN தேவை', 'error');
        return;
      }
      const now = new Date().toISOString();
      const updated = accounts.map((acc) =>
        acc.id === editingId
          ? {
              ...acc,
              username: acc.role === 'admin' ? acc.username : cleanUsername,
              displayName: cleanDisplay,
              pinHash: cleanPin ? hashPin(cleanPin) : acc.pinHash,
              updatedAt: now,
            }
          : acc
      );
      onSaveAccounts(updated);
      onNotify(`Updated user ${cleanUsername} / புதுப்பிக்கப்பட்டது`, 'success');
      resetForm();
      return;
    }

    if (!isValidFourDigitPin(cleanPin)) {
      onNotify('Enter a 4-digit PIN (e.g. 1234) / 4-இலக்க PIN தேவை', 'error');
      return;
    }

    const newAcc = createSupplierAccount(cleanUsername, cleanDisplay, cleanPin);
    onSaveAccounts([...accounts, newAcc]);
    onNotify(`Created supplier ${newAcc.username} / உருவாக்கப்பட்டது`, 'success');
    resetForm();
  };

  const startEdit = (acc: UserAccount) => {
    setEditingId(acc.id);
    setUsername(acc.username);
    setDisplayName(acc.displayName);
    setPin('');
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.role === 'admin') {
      onNotify('Admin account cannot be deleted', 'error');
      setDeleteTarget(null);
      return;
    }
    const next = accounts.filter((a) => a.id !== deleteTarget.id);
    onSaveAccounts(next);
    if (editingId === deleteTarget.id) resetForm();
    onNotify(`Removed supplier ${deleteTarget.username}`, 'info');
    setDeleteTarget(null);
  };

  const suppliers = accounts.filter((a) => a.role === 'supplier');
  const adminAccount = accounts.find((a) => a.role === 'admin');

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-[#0f172a] text-[#10b981] flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              Supplier User Management / சப்ளையர் பயனர் மேலாண்மை
            </h2>
            <p className="text-xs text-slate-500">
              Add or update supplier login usernames and 4-digit PINs. Each supplier has isolated Master Data &amp; Logs.
            </p>
          </div>
        </div>
      </div>

      {/* Add / Edit Supplier Form */}
      <form
        onSubmit={handleSubmit}
        className={`rounded-2xl p-4 border-2 space-y-3.5 transition ${
          editingId ? 'border-[#10b981] bg-emerald-50/40' : 'border-slate-200 bg-slate-50'
        }`}
        autoComplete="off"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-bold text-slate-900">
            {editingId ? `Edit Account (${username})` : 'Add Supplier Login / புதிய சப்ளையர்'}
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="min-h-[36px] px-3 rounded-full border border-slate-300 bg-white text-xs font-bold text-slate-700 inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" /> Cancel
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Username / பயனர் பெயர் *
            </label>
            <input
              type="text"
              value={username}
              disabled={editingId === 'USR-ADMIN'}
              onChange={(e) => setUsername(e.target.value.toUpperCase())}
              placeholder="e.g. SUP01"
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 bg-white disabled:bg-slate-100 font-mono text-sm font-bold text-slate-900 uppercase placeholder:font-sans placeholder:font-normal placeholder:normal-case"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Supplier Name / சப்ளையர் பெயர்
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Sri Murugan Engg"
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              4-Digit PIN {editingId ? '(blank = keep)' : '*'}
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="••••"
                className="w-full min-h-[46px] pl-9 pr-3 rounded-xl border border-slate-300 bg-white font-mono text-base font-bold tracking-[0.3em] text-slate-900"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          className="min-h-[46px] px-6 rounded-full bg-[#0f172a] hover:bg-slate-800 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition shadow-sm"
        >
          {editingId ? <Check className="w-4 h-4 text-[#10b981]" /> : <UserPlus className="w-4 h-4 text-[#10b981]" />}
          {editingId ? 'Save Account / சேமி' : 'Add Supplier / சப்ளையர் சேர்'}
        </button>
      </form>

      {/* Accounts List */}
      <div className="divide-y divide-slate-200 border border-slate-200 rounded-2xl overflow-hidden">
        {adminAccount && (
          <div className="p-3.5 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono font-extrabold text-sm text-[#0f172a]">
                  {adminAccount.username}
                </span>
                <span className="text-[11px] font-bold text-emerald-700">
                  Admin Account
                </span>
              </div>
              <div className="text-xs text-slate-600">{adminAccount.displayName}</div>
            </div>
            <button
              type="button"
              onClick={() => startEdit(adminAccount)}
              className="min-h-[38px] px-3.5 rounded-full border border-slate-300 bg-white text-xs font-bold text-slate-800 hover:bg-slate-100 inline-flex items-center gap-1"
            >
              <Edit3 className="w-3.5 h-3.5" /> Reset PIN
            </button>
          </div>
        )}

        {suppliers.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            No supplier accounts created yet. Add a supplier above to assign their login username &amp; 4-digit PIN.
          </div>
        ) : (
          suppliers.map((acc) => {
            const partsCount = loadMasterParts(acc.id).length;
            const slipsCount = loadPackingSlips(acc.id).length;

            return (
              <div
                key={acc.id}
                className="p-3.5 bg-white hover:bg-slate-50 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2">
                    <span className="font-mono font-extrabold text-sm text-slate-900">
                      {acc.username}
                    </span>
                    <span className="text-xs text-slate-400">·</span>
                    <span className="text-sm font-semibold text-slate-700">
                      {acc.displayName}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                    {partsCount} master parts · {slipsCount} slips saved · PIN: ••••
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEdit(acc)}
                    className="min-h-[38px] px-3.5 rounded-full bg-[#0f172a] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit / திருத்து
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(acc)}
                    className="min-h-[38px] px-3.5 rounded-full border border-red-300 bg-white text-red-700 hover:bg-red-50 text-xs font-bold inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Remove Supplier Login? / சப்ளையரை நீக்கவா?"
        description={
          deleteTarget
            ? `Remove login access for ${deleteTarget.username} (${deleteTarget.displayName})? Their saved packing slip history stays preserved in storage.`
            : ''
        }
        confirmLabel="Remove / நீக்கு"
        destructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
};
