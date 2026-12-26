import type { Supabase } from '@/auth/supabase';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Config } from '@/boot/config';
import { initCms } from '@/cms/client';
import { API_2, API_3 } from '@/cms/naming';
import { createPages } from '@/cms/pages';
import { config, crumbShell, ok } from '@/test/cms';
import { onListingChange } from './bus';
import { CHANGE_EVENT, editorTopic, publicTopic } from '@/cms/contract';
import { connect, topics } from './realtime';
import { startLive } from './start';

type Handler = (message: { payload: unknown }) => void;

function fakeSupabase() {
	const channels: { topic: string; opts: unknown; handler?: Handler; status?: (s: string) => void }[] = [];
	let authListener: ((event: string, session: unknown) => void) | undefined;
	const client = {
		channel(topic: string, opts: unknown) {
			const entry: (typeof channels)[number] = { topic, opts };
			channels.push(entry);
			const channel = {
				on(_type: string, _filter: unknown, handler: Handler) {
					entry.handler = handler;
					return channel;
				},
				subscribe(status: (s: string) => void) {
					entry.status = status;
					return channel;
				},
			};
			return channel;
		},
		removeChannel: vi.fn(async () => 'ok'),
		auth: {
			onAuthStateChange(listener: (event: string, session: unknown) => void) {
				authListener = listener;
				return { data: { subscription: { unsubscribe: vi.fn() } } };
			},
		},
	};
	return { client: client as unknown as Supabase, channels, signIn: (s: unknown) => authListener?.('SIGNED_IN', s), removeChannel: client.removeChannel };
}

function setup(cmsConfig: Config = config) {
	vi.useFakeTimers();
	window.history.replaceState(null, '', '/en/journal');
	const pages = createPages(cmsConfig, { request: async () => ok({ kind: 'not-found' }) });
	const cms = initCms(cmsConfig, crumbShell(), pages);
	const invalidate = vi.spyOn(pages, 'invalidate');
	const reloadShell = vi.spyOn(cms, 'reloadShell').mockResolvedValue(crumbShell());
	const fake = fakeSupabase();
	const stop = connect(cms, window, async () => fake.client);
	return { cms, invalidate, reloadShell, fake, stop };
}

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe('live updates', () => {
	it('join the public topic as a private channel and reload named pages a second after the last message', async () => {
		const { invalidate, reloadShell, fake, stop } = setup();
		await vi.waitFor(() => expect(fake.channels).toHaveLength(1));
		const [pub] = fake.channels;
		expect(pub?.topic).toBe('cms:crumb');
		expect(pub?.opts).toEqual({ config: { private: true } });
		const bases = vi.fn();
		const off = onListingChange(bases);
		pub?.handler?.({ payload: { paths: ['/en/journal'], bases: ['posts'], id: 1 } });
		pub?.handler?.({ payload: { nonsense: true } });
		vi.advanceTimersByTime(999);
		expect(invalidate).not.toHaveBeenCalled();
		vi.advanceTimersByTime(1);
		expect(invalidate).toHaveBeenCalledWith(['/en/journal']);
		// /en/journal is a header menu item: the shell reloads too
		expect(reloadShell).toHaveBeenCalledTimes(1);
		expect(bases).toHaveBeenCalledWith(['posts']);
		pub?.handler?.({ payload: { all: true } });
		vi.advanceTimersByTime(1000);
		expect(invalidate).toHaveBeenLastCalledWith('all');
		expect(bases).toHaveBeenLastCalledWith('all');
		off();
		stop();
	});
	it('join the editors topic while someone is signed in, and leave it on sign-out', async () => {
		const { fake, stop } = setup();
		await vi.waitFor(() => expect(fake.channels).toHaveLength(1));
		fake.signIn({ user: {} });
		expect(fake.channels.map((c) => c.topic)).toEqual(['cms:crumb', 'cms-edit:crumb']);
		expect(fake.channels[1]?.opts).toEqual({ config: { private: true } });
		stop();
		expect(fake.removeChannel).toHaveBeenCalledTimes(2);
	});
	it('join cms:<vault id> and cms-edit:<vault id> against API 2.5 and 3.0 alike', async () => {
		for (const naming of [API_2, API_3]) {
			const { fake, stop } = setup({ ...config, vaultId: '758ee6a051e2', naming });
			await vi.waitFor(() => expect(fake.channels).toHaveLength(1));
			fake.signIn({ user: {} });
			expect(fake.channels.map((c) => c.topic)).toEqual(['cms:758ee6a051e2', 'cms-edit:758ee6a051e2']);
			stop();
			vi.useRealTimers();
		}
	});
	it('reload the page on screen and the shell as soon as a dropped channel joins again', async () => {
		const { invalidate, reloadShell, fake, stop } = setup();
		await vi.waitFor(() => expect(fake.channels).toHaveLength(1));
		const pub = fake.channels[0];
		pub?.status?.('SUBSCRIBED');
		expect(invalidate).not.toHaveBeenCalled();
		pub?.status?.('CHANNEL_ERROR');
		pub?.status?.('SUBSCRIBED');
		expect(invalidate).toHaveBeenCalledWith(['/en/journal']);
		expect(reloadShell).toHaveBeenCalledTimes(1);
		stop();
	});
	it('reload on focus while a channel stays down', async () => {
		const { invalidate, fake, stop } = setup();
		await vi.waitFor(() => expect(fake.channels).toHaveLength(1));
		fake.channels[0]?.status?.('SUBSCRIBED');
		window.dispatchEvent(new Event('focus'));
		expect(invalidate).not.toHaveBeenCalled();
		fake.channels[0]?.status?.('TIMED_OUT');
		window.dispatchEvent(new Event('focus'));
		expect(invalidate).toHaveBeenCalledWith(['/en/journal']);
		stop();
	});
	it('watch the editors topic too, but not count a join it was refused as a drop', async () => {
		const { invalidate, fake, stop } = setup();
		await vi.waitFor(() => expect(fake.channels).toHaveLength(1));
		fake.channels[0]?.status?.('SUBSCRIBED');
		fake.signIn({ user: {} });
		const edit = fake.channels[1];
		// a reader who is no editor: Realtime refuses the join
		edit?.status?.('CHANNEL_ERROR');
		window.dispatchEvent(new Event('focus'));
		expect(invalidate).not.toHaveBeenCalled();
		// an editor whose channel joined and then dropped: reloaded when it is back
		edit?.status?.('SUBSCRIBED');
		edit?.status?.('CLOSED');
		edit?.status?.('SUBSCRIBED');
		expect(invalidate).toHaveBeenCalledWith(['/en/journal']);
		stop();
	});
	it('use the contract topics and event', () => {
		expect([topics.event, topics.public('s'), topics.editor('s')]).toEqual([CHANGE_EVENT, publicTopic('s'), editorTopic('s')]);
	});
	it('stay off when the site turned live updates off', () => {
		const cms = initCms(config, crumbShell({ live: false }));
		const stop = startLive(cms);
		expect(typeof stop).toBe('function');
		stop();
	});
});
