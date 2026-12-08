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
 * The People tab of a record in the console: the people the case mentions and how many other cases each is in
 * Everything from the server is written with .text() or as attribute values set through jQuery
 */

"use strict";

import $ from "jquery";
import localise from "localise";
import { handleLogout } from "common";

export function showCasePeople(sId, instanceid, tz) {
	$('#cp_table tbody').empty();
	$('#cp_none').addClass('d-none');
	$('#people_count').text('');
	$.ajax({
		url: '/surveyKPI/persons/case/' + encodeURIComponent(sId) + '?instanceid=' + encodeURIComponent(instanceid)
			+ '&tz=' + encodeURIComponent(tz),
		dataType: 'json',
		cache: false,
		success: function(data) {
			if(handleLogout(data)) {
				render(data || []);
			}
		},
		error: function(xhr) {
			if(xhr.readyState == 0 || xhr.status == 0) {
				return;
			}
			$('#cp_none').removeClass('d-none').text(localise.set["c_error"] + ': ' + xhr.status);
		}
	});
}

function render(people) {
	var $body = $('#cp_table tbody').empty();

	$('#people_count').text(people.length ? people.length : '');
	$('#cp_none').toggleClass('d-none', people.length > 0).text(localise.set["pi_none_case"]);

	people.forEach(function(p) {
		var $tr = $('<tr>'),
			$open = $('<a class="btn btn-sm btn-outline-primary">');

		$open.attr('href', '/app/tasks/people.html?person=' + encodeURIComponent(p.personId))
			.text(localise.set["pi_open"]);

		$tr.append($('<td>').text(p.role || ''));
		$tr.append($('<td>').text(p.name || ''));
		$tr.append($('<td>').text(p.dob || ''));
		$tr.append($('<td>').text(p.phone || ''));
		$tr.append($('<td>').text(p.idNumber || ''));
		$tr.append($('<td>').text(p.email || ''));
		$tr.append($('<td>').text(p.otherCases ? String(p.otherCases) : ''));
		$tr.append($('<td class="text-nowrap">').append($open));
		$body.append($tr);
	});
}
