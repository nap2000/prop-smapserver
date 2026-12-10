/*
This file is part of SMAP.

SMAP is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

SMAP is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU General Public License for more details.

You should have received a copy of the GNU General Public License
along with SMAP.  If not, see <http://www.gnu.org/licenses/>.

*/

/*
 * People: the people mentioned in cases, found by name, phone, id number or email.  A person shows the cases they
 * are in, and suggestions that they are somebody else too, to confirm or reject.
 * Everything from the server is written with .text() or as attribute values set through jQuery
 */

"use strict";

import localise from "../../../smapServer/WebContent/js/app/localise";
import globals from "../../../smapServer/WebContent/js/app/globals.js";
import {
	addHourglass,
	getLoggedInUser,
	handleLogout,
	removeHourglass,
	setupUserProfile
} from "../../../smapServer/WebContent/js/app/common";

const $ = window.$;

var gUserLocale = navigator.language;
try {
	gUserLocale = localStorage.getItem("user_locale") || navigator.language;
} catch (error) {
	gUserLocale = navigator.language;
}
window.gUserLocale = gUserLocale;

var gPerson;		// The person shown

localise.initLocale(gUserLocale).then(function () {

	$(document).ready(function() {

		setTheme();
		setupUserProfile();
		localise.setlang();

		getLoggedInUser(undefined, false, false, undefined);

		$('#pi_search').click(function(e) {
			e.preventDefault();
			search($('#pi_q').val());
		});
		$('#pi_q').on('keydown', function(e) {
			if(e.key === 'Enter') {
				e.preventDefault();
				search($(this).val());
			}
		});
		$('#pi_review').click(function(e) {
			e.preventDefault();
			$('#pi_q').val('');
			search('');
		});
		$('#m_refresh').click(function(e) {
			e.preventDefault();
			search($('#pi_q').val());
			if(gPerson) {
				showPerson(gPerson);
			}
		});
		$('#pi_results').on('click', 'tr[data-id]', function() {
			showPerson($(this).data('id'));
		});
		$('#pi_sugg').on('click', '.pi_decide', function() {
			decide($(this).data('id'), $(this).data('same') === true, $(this).data('other'));
		});
		$('#pi_sugg').on('click', '.pi_other', function(e) {
			e.preventDefault();
			showPerson($(this).data('id'));
		});
		$('#pi_mentions').on('click', '.pi_separate', function() {
			if(confirm(localise.set["pi_separate_confirm"])) {
				separate($(this).data('id'));
			}
		});

		var person = parseInt(new URLSearchParams(window.location.search).get('person'), 10);
		if(person > 0) {
			showPerson(person);
		}
		search('');
	});
});

function timezone() {
	return globals.gTimezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

function showError(xhr) {
	if(xhr.readyState == 0 || xhr.status == 0) {
		return;
	}
	$('#pi_error').removeClass('d-none').text(xhr.responseText || (localise.set["c_error"] + ': ' + xhr.status));
}

/*
 * People matching the query, or with suggestions to review when it is empty
 */
function search(q) {
	$('#pi_error').addClass('d-none');
	addHourglass();
	$.ajax({
		url: '/surveyKPI/persons?q=' + encodeURIComponent(q.trim()) + '&tz=' + encodeURIComponent(timezone()),
		dataType: 'json',
		cache: false,
		success: function(data) {
			removeHourglass();
			if(handleLogout(data)) {
				showResults(data || [], q.trim());
			}
		},
		error: function(xhr) {
			removeHourglass();
			showError(xhr);
		}
	});
}

/*
 * Mark the person shown in the list, if they are in it
 */
function highlight() {
	$('#pi_results tr').removeClass('table-primary');
	$('#pi_results tr[data-id]').filter(function() {
		return $(this).data('id') === gPerson;
	}).addClass('table-primary');
}

function showResults(people, q) {
	var $body = $('#pi_results tbody').empty();
	$('#pi_none').toggleClass('d-none', people.length > 0)
		.text(q ? localise.set["pi_nobody"] : localise.set["pi_sugg_none"]);
	people.forEach(function(p) {
		var $tr = $('<tr role="button">').attr('data-id', p.id),
			$name = $('<td>').text(p.name || '');
		if(p.suggested) {
			$name.append(' ').append($('<span class="badge bg-warning text-dark">').text(localise.set["pi_review_badge"]));
		}
		$tr.append($name);
		$tr.append($('<td>').text(p.roles || ''));
		$tr.append($('<td class="text-end">').text(String(p.cases)));
		if(p.id === gPerson) {
			$tr.addClass('table-primary');
		}
		$body.append($tr);
	});
}

function showPerson(id) {
	gPerson = id;
	highlight();
	$('#pi_error').addClass('d-none');
	addHourglass();
	$.ajax({
		url: '/surveyKPI/persons/' + encodeURIComponent(id) + '?tz=' + encodeURIComponent(timezone()),
		dataType: 'json',
		cache: false,
		success: function(p) {
			removeHourglass();
			if(handleLogout(p)) {
				renderPerson(p);
			}
		},
		error: function(xhr) {
			removeHourglass();
			$('#pi_person').addClass('d-none');
			showError(xhr);
		}
	});
}

function renderPerson(p) {
	$('#pi_person').removeClass('d-none');
	$('#pi_name').text(p.name || '');

	var status = p.contactStatus;
	$('#pi_contact').toggleClass('d-none', !status).empty();
	if(status) {
		$('#pi_contact').append($('<span>').text(localise.set["pi_contact"] + ': '))
			.append($('<a href="/app/tasks/contacts.html">').text(p.contactLabel || status));
	}
	$('#pi_hidden').toggleClass('d-none', !(p.hidden > 0))
		.text(localise.set["pi_hidden"].replace('%s1', p.hidden));

	var $body = $('#pi_mentions tbody').empty(),
		mentions = p.mentions || [];
	mentions.forEach(function(m) {
		var $tr = $('<tr>'),
			$open = $('<a class="btn btn-sm btn-outline-primary">'),
			$sep = $('<button type="button" class="btn btn-sm btn-outline-secondary pi_separate ms-1">');

		$open.attr('href', '/app/tasks/managed_forms.html?id=' + encodeURIComponent(m.sId)
			+ '&instanceid=' + encodeURIComponent(m.instanceid)).text(localise.set["cl_open"]);
		$sep.data('id', m.id).text(localise.set["pi_separate"]).attr('title', localise.set["pi_separate_h"]);

		$tr.append($('<td>').text(m.role || ''));
		$tr.append($('<td>').text(m.name || ''));
		$tr.append($('<td>').text(m.dob || ''));
		$tr.append($('<td>').text(m.phone || ''));
		$tr.append($('<td>').text(m.idNumber || ''));
		$tr.append($('<td>').text(m.email || ''));
		$tr.append($('<td>').text(m.surveyName || ''));
		$tr.append($('<td>').text(m.key ? m.key : '#' + m.prikey));
		$tr.append($('<td>').text(m.closed ? localise.set["c_closed"] : localise.set["cl_open_status"]));
		var $act = $('<td class="text-nowrap">').append($open);
		if(mentions.length > 1) {
			$act.append($sep);
		}
		$tr.append($act);
		$body.append($tr);
	});

	var $sugg = $('#pi_sugg tbody').empty(),
		sugg = p.suggestions || [];
	$('#pi_sugg_none').toggleClass('d-none', sugg.length > 0);
	sugg.forEach(function(s) {
		var $tr = $('<tr>'),
			$other = $('<a href="#" class="pi_other">').data('id', s.personB).text(s.nameB || ('#' + s.personB)),
			$same = $('<button type="button" class="btn btn-sm btn-success pi_decide">'),
			$diff = $('<button type="button" class="btn btn-sm btn-outline-danger pi_decide ms-1">');

		$same.data('id', s.id).data('same', true).data('other', s.personB).text(localise.set["pi_same"]);
		$diff.data('id', s.id).data('same', false).text(localise.set["pi_different"]);

		// Where the other person is mentioned: role, date of birth, form and record
		var $where = $('<ul class="list-unstyled small mb-0">');
		(s.mentionsB || []).forEach(function(m) {
			var parts = [m.role, m.dob, m.surveyName, m.key ? m.key : '#' + m.prikey].filter(function(x) { return x; });
			$where.append($('<li>').text(parts.join(', ')));
		});

		$tr.append($('<td>').append($other));
		$tr.append($('<td>').append($where));
		$tr.append($('<td class="text-nowrap">').text(localise.set["pi_score"] + ' ' + Math.round(s.score * 100) + '%'));
		$tr.append($('<td class="text-nowrap text-end">').append($same).append($diff));
		$sugg.append($tr);
	});
}

function post(url, data, done) {
	$('#pi_error').addClass('d-none');
	addHourglass();
	$.ajax({
		type: 'POST',
		url: url,
		contentType: 'application/x-www-form-urlencoded',
		cache: false,
		data: data,
		success: function(r) {
			removeHourglass();
			if(handleLogout(r)) {
				done(r);
			}
		},
		error: function(xhr) {
			removeHourglass();
			showError(xhr);
		}
	});
}

function decide(matchId, same, other) {
	post('/surveyKPI/persons/match/' + encodeURIComponent(matchId), { same: same, tz: timezone() }, function() {
		// Two people that are joined keep the lower id
		showPerson(same && other ? Math.min(gPerson, other) : gPerson);
		search($('#pi_q').val());
	});
}

function separate(mentionId) {
	post('/surveyKPI/persons/mention/' + encodeURIComponent(mentionId) + '/separate', { tz: timezone() }, function() {
		showPerson(gPerson);
	});
}
