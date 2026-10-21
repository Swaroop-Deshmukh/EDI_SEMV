'use client';

import React, { useState } from 'react';
import { Users, Shield, Plus, X, Check } from 'lucide-react';
import { SYSTEM_USERS, User } from '@/types';

export default function UsersManagementPage() {
  const [users, setUsers] = useState<User[]>(SYSTEM_USERS);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<'Auditor' | 'Senior Auditor' | 'Administrator'>('Auditor');

  const handleAddUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim()) return;
    const newUser: User = {
      id: `usr-${Date.now()}`,
      name: newName.trim(),
      email: newEmail.trim(),
      role: newRole,
      employeeId: `AUD-${Math.floor(1000 + Math.random() * 9000)}`,
      department: 'Directorate of Public Procurement Audits',
      assignedCasesCount: 0,
    };
    setUsers([...users, newUser]);
    setIsAddModalOpen(false);
    setNewName('');
    setNewEmail('');
  };

  return (
    <div className="space-y-5">
      <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-2xs font-bold uppercase tracking-wider text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
              ADMINISTRATION
            </span>
          </div>
          <h2 className="text-lg font-bold text-slate-900">User Accounts & Role Permissions</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Manage auditor accounts, clearance levels, and role privileges.
          </p>
        </div>

        <button
          onClick={() => setIsAddModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors shadow-2xs"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add User Account</span>
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left gov-table">
            <thead>
              <tr>
                <th>Officer Name</th>
                <th>Employee ID & Email</th>
                <th>Assigned Role</th>
                <th>Department</th>
                <th>Active Cases</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/80">
                  <td className="font-bold text-xs text-slate-900">{u.name}</td>
                  <td>
                    <span className="font-mono text-xs text-slate-800 block">{u.employeeId}</span>
                    <span className="text-2xs text-slate-400">{u.email}</span>
                  </td>
                  <td>
                    <span className="text-2xs font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                      {u.role}
                    </span>
                  </td>
                  <td className="text-xs text-slate-700">{u.department}</td>
                  <td className="font-mono text-xs font-semibold text-slate-900">{u.assignedCasesCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-lg shadow-xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Add Auditor User Account</h3>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddUser} className="p-4 space-y-3">
              <div>
                <label className="block text-2xs font-bold text-slate-700 uppercase mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Ramesh Chandra"
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded focus:ring-2 focus:ring-slate-900 text-slate-900"
                />
              </div>
              <div>
                <label className="block text-2xs font-bold text-slate-700 uppercase mb-1">Gov Email</label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="e.g. ramesh.c@audit.gov.in"
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded focus:ring-2 focus:ring-slate-900 text-slate-900"
                />
              </div>
              <div>
                <label className="block text-2xs font-bold text-slate-700 uppercase mb-1">Assigned Role</label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as any)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded focus:ring-2 focus:ring-slate-900 text-slate-900"
                >
                  <option value="Auditor">Auditor</option>
                  <option value="Senior Auditor">Senior Auditor</option>
                  <option value="Administrator">Administrator</option>
                </select>
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded"
                >
                  Create Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
