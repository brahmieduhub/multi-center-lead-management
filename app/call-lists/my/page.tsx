
'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AuthCard } from '@/app/components/auth-card';
import { readJson } from '@/app/components/http';
import { useAuth } from '@/app/components/auth-context';
import type { CallList, CallListItem, School } from '@/lib/types';

export default function MyCallListPage() {
  const auth = useAuth();
  const { currentUser } = auth;
  const [callLists, setCallLists] = useState<CallList[]>([]);
  const [callList, setCallList] = useState<(CallList & { items?: CallListItem[] }) | null>(null);
  const [loading, setLoading] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameFilter, setNameFilter] = useState('');
  const [phoneFilter, setPhoneFilter] = useState('');
  const [schoolFilter, setSchoolFilter] = useState('');
  const [schools, setSchools] = useState<School[]>([]);
  const [selectedListId, setSelectedListId] = useState('');
  const activeBranchId = currentUser?.currentBranch?.id ?? null;

  useEffect(() => {
    const storedListId = localStorage.getItem('selectedCallListId');
    if (storedListId) {
      setSelectedListId(storedListId);
    }
  }, []);

  const loadSchools = async () => {
    const response = await fetch('/api/schools');
    if (response.ok) {
      const data = await readJson<{ data?: School[] }>(response);
      setSchools(data?.data ?? []);
    }
  };

  const loadCallListDetails = async (listId: number) => {
    setDetailsLoading(true);
    setError(null);
    try {
      const detailResponse = await fetch(`/api/call-lists/${listId}`);
      if (!detailResponse.ok) throw new Error('Failed to load call list');
      const detailPayload = await readJson<{ data?: CallList & { items?: CallListItem[] } }>(detailResponse);
      setCallList(detailPayload?.data ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
      setCallList(null);
    } finally {
      setDetailsLoading(false);
    }
  };

  const loadMyCallLists = async () => {
    if (!currentUser) return;
    setLoading(true);
    setError(null);
    try {
      const listsResponse = await fetch('/api/call-lists');
      if (!listsResponse.ok) throw new Error('Failed to load call lists');
      const listsPayload = await readJson<{ data?: CallList[] }>(listsResponse);
      const lists = listsPayload?.data ?? [];
      setCallLists(lists);

      if (selectedListId && lists.some((list) => list.id.toString() === selectedListId)) {
        await loadCallListDetails(Number(selectedListId));
      } else {
        setSelectedListId('');
        setCallList(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
      setCallLists([]);
      setCallList(null);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectCallList = async (listId: string) => {
    setSelectedListId(listId);
    localStorage.setItem('selectedCallListId', listId);
    setCallList(null);
    setNameFilter('');
    setPhoneFilter('');
    setSchoolFilter('');
    if (listId) {
      await loadCallListDetails(Number(listId));
    }
  };

  const handleStartCalling = async () => {
    if (!callList) return;

    await fetch(`/api/call-lists/${callList.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ setActive: true }),
    });

    const firstPending = callList.items?.find((item) => item.status === 'pending');
    if (firstPending) {
      window.location.href = `/leads/${firstPending.leadId}?fromCallList=true&callListId=${callList.id}`;
    } else {
      alert('No pending items in this list');
    }
  };

  useEffect(() => {
    if (currentUser) {
      loadMyCallLists();
      loadSchools();
    }
  }, [currentUser, activeBranchId]);

  useEffect(() => {
    if (!currentUser) return;

    const refreshOnFocus = () => {
      loadMyCallLists();
      loadSchools();
    };

    window.addEventListener('focus', refreshOnFocus);
    return () => window.removeEventListener('focus', refreshOnFocus);
  }, [currentUser, activeBranchId, selectedListId]);

  if (!currentUser) {
    return <AuthCard auth={auth} />;
  }

  const filteredItems = callList?.items?.filter((item) => {
    const matchesName = nameFilter
      ? (item.leadName ?? '').toLowerCase().includes(nameFilter.toLowerCase())
      : true;
    const matchesPhone = phoneFilter
      ? (item.leadPhone ?? '').replace(/\s/g, '').includes(phoneFilter.replace(/\s/g, ''))
      : true;
    const matchesSchool = schoolFilter
      ? (item.leadSchoolName ?? '').toLowerCase().includes(schoolFilter.toLowerCase())
      : true;
    return matchesName && matchesPhone && matchesSchool;
  });

  return (
    <div className='grid mobile-staff' style={{ gap: 24 }}>
      <div className='actions spread'>
        <div>
          <h1 className='page-title'>My Call List</h1>
          <p className='page-subtitle'>
            {callList ? `${callList.completedCount ?? 0}/${callList.itemCount ?? 0} completed` : 'Select a call list'}
          </p>
        </div>
        <div className='actions'>
          <Link className='chip' href='/leads'>
            Dashboard
          </Link>
          <Link className='chip' href='/profile'>
            Profile
          </Link>
        </div>
      </div>

      {error && <div className='card'><p className='muted'>{error}</p></div>}

      <div className='card'>
        <div className='actions' style={{ justifyContent: 'space-between', gap: 12 }}>
          <div>
            <h2 style={{ margin: 0 }}>Choose Call List</h2>
            <p className='muted' style={{ margin: '4px 0 0' }}>
              Pick the list you want to work on now.
            </p>
          </div>
          <Link className='chip light' href='/call-lists'>
            Manage
          </Link>
        </div>
        <div className='actions' style={{ marginTop: 16 }}>
          <select
            value={selectedListId}
            onChange={(e) => handleSelectCallList(e.target.value)}
            disabled={loading || callLists.length === 0}
            style={{ flex: 1, minWidth: 180 }}
          >
            <option value=''>Select call list</option>
            {callLists.map((list) => (
              <option key={list.id} value={list.id}>
                {list.name} ({list.completedCount ?? 0}/{list.itemCount ?? 0}){list.isActive ? ' - Active' : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className='card'><p className='muted'>Loading...</p></div>
      ) : callLists.length === 0 ? (
        <div className='card'>
          <p className='muted'>No call list yet. Go to Leads and use 'Set as Call List' to create one.</p>
          <div className='actions' style={{ marginTop: 12 }}>
            <Link className='chip active orange' href='/leads'>
              Go to Leads
            </Link>
          </div>
        </div>
      ) : detailsLoading ? (
        <div className='card'><p className='muted'>Loading call list...</p></div>
      ) : !callList ? (
        <div className='card'>
          <p className='muted'>Select a call list above to view leads and start calling.</p>
        </div>
      ) : (
        <>
          <div className='card'>
            <div className='actions' style={{ justifyContent: 'space-between' }}>
              <h2 style={{ margin: 0 }}>{callList.name}</h2>
              <button
                type='button'
                className='chip active orange'
                onClick={handleStartCalling}
                disabled={(callList.itemCount ?? 0) === 0}
              >
                Start Calling
              </button>
            </div>
          </div>

          <div className='card'>
            <div className='actions' style={{ marginBottom: 16, flexWrap: 'wrap' }}>
              <input
                placeholder='Filter by name...'
                value={nameFilter}
                onChange={(e) => setNameFilter(e.target.value)}
                style={{ flex: 1, minWidth: 120 }}
              />
              <input
                placeholder='Filter by phone...'
                value={phoneFilter}
                onChange={(e) => setPhoneFilter(e.target.value)}
                style={{ flex: 1, minWidth: 120 }}
              />
              <select
                value={schoolFilter}
                onChange={(e) => setSchoolFilter(e.target.value)}
                style={{ flex: 1, minWidth: 120 }}
              >
                <option value=''>All schools</option>
                {schools.map((school) => (
                  <option key={school.id} value={school.name}>
                    {school.name}
                  </option>
                ))}
              </select>
              {(nameFilter || phoneFilter || schoolFilter) && (
                <button
                  className='chip light'
                  onClick={() => { setNameFilter(''); setPhoneFilter(''); setSchoolFilter(''); }}
                >
                  Clear
                </button>
              )}
            </div>
            <div className='grid' style={{ gap: 8 }}>
              {filteredItems && filteredItems.length > 0 ? (
                filteredItems.map((item, index) => (
                  <div
                    key={item.id}
                    className='mobile-lead-card card soft'
                    style={{
                      borderLeft: `4px solid ${item.status === 'done' ? 'var(--success, #22c55e)' : 'var(--warning, #f59e0b)'}`,
                      backgroundColor: item.status === 'done' ? 'rgba(34, 197, 94, 0.1)' : undefined
                    }}
                  >
                    <div className='mobile-lead-row'>
                      <span
                        style={{
                          fontWeight: 600,
                          minWidth: 28,
                          color: item.status === 'done' ? 'var(--success, #22c55e)' : 'var(--text)'
                        }}
                      >
                        {index + 1}.
                      </span>
                      <div style={{ flex: 1 }}>
                        <div
                          className='mobile-lead-name'
                          style={{
                            textDecoration: item.status === 'done' ? 'line-through' : 'none',
                            opacity: item.status === 'done' ? 0.7 : 1
                          }}
                        >
                          {item.leadName ?? `Lead #${item.leadId}`}
                        </div>
                        <div className='mobile-lead-sub'>
                          {item.leadPhone ?? 'No phone'}
                          {item.leadSchoolName && (
                            <span style={{ marginLeft: 8, color: 'var(--muted)' }}>
                              | {item.leadSchoolName}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className='actions'>
                        {item.status === 'done' ? (
                          <span className='status-pill closed' style={{ backgroundColor: 'var(--success, #22c55e)' }}>
                            Done
                          </span>
                        ) : (
                          <span className='status-pill new' style={{ backgroundColor: 'var(--warning, #f59e0b)' }}>
                            Pending
                          </span>
                        )}
                      </div>
                    </div>
                    <div className='mobile-lead-row'>
                      <Link className='chip' href={`/leads/${item.leadId}?fromCallList=true&callListId=${callList.id}`}>
                        Open
                      </Link>
                      {item.leadPhone && (
                        <a href={`tel:${item.leadPhone}`}>
                          <span className='chip light'>Call</span>
                        </a>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <p className='muted'>No leads in this list.</p>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
